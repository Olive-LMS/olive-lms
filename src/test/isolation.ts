import { isDeepStrictEqual, inspect } from 'node:util'
import { PGlite } from '@electric-sql/pglite'
import { eq, getTableColumns, is } from 'drizzle-orm'
import { getTableConfig, PgTable, type PgColumn } from 'drizzle-orm/pg-core'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { isValidElement } from 'react'
import type { Database } from '@/db/client'
import * as schema from '@/db/schema'
import { vi } from 'vitest'
import type { CurrentUser } from '@/server/auth/current-user'
import { birchAndWillow, larch, load, NOW } from './two-institutions'

/**
 * Tells whether an operation can notice that a second institution exists.
 *
 * Larch College lives alone in one database, and beside Birch and Willow
 * Institute in another. An operation done by somebody at Larch has to go the
 * same way in both: the same answer, the same rows out of every statement, and
 * the same rows left behind, with every row of Birch and Willow's untouched.
 * Comparing the two catches what looking for a foreign name would not, such as
 * a count that is too high or a refusal that gives away what exists.
 */

/** What an operation is told, by name. */
export type Input = Readonly<Record<string, string>>

export type Case = {
  /** Which of Larch's people do it. It is tried as each. */
  as: readonly string[]
  /**
   * What arrives unchecked. Every id or address of Larch's in here is also
   * tried as each of Birch and Willow's of the same kind.
   */
  sends?: Input | ((user: CurrentUser) => Input)
  /** What whoever calls this has already checked, so it is only ever Larch's. */
  given?: Input
  call: (user: CurrentUser, input: Input) => Promise<unknown>
  /** Why this may read rows of every institution. What it answers and writes is still compared. */
  readsAll?: string
  /** Set when doing it as somebody ordinarily would has to change something. */
  writes?: boolean
}

export const TABLES = Object.values(schema).filter((value) => is(value, PgTable))

let current: PGlite
let trace: string[] = []

/** Adds something other than a statement to what is compared, such as a file being opened. */
export const record = (what: string) => void trace.push(what)

const query: PGlite['query'] = async (text, params, options) => {
  const result = await current.query<never>(text, params, options)
  trace.push(`${text} ${inspect(params)}`)
  // A row at a time and later sorted: without an order, none is promised.
  for (const row of result.rows) trace.push(`${JSON.stringify(row)} from ${text}`)
  return result
}

/**
 * A connection to whichever database is in use, that keeps what comes back.
 *
 * Every run happens inside one transaction that is thrown away, so a
 * transaction of the application's own is a savepoint here.
 */
const connection = {
  query,
  async transaction<T>(work: (tx: unknown) => Promise<T>): Promise<T> {
    await current.exec('savepoint app')
    try {
      const result = await work(connection)
      await current.exec('release savepoint app')
      return result
    } catch (error) {
      await current.exec('rollback to savepoint app')
      throw error
    }
  },
}
const db = drizzle({ client: connection as unknown as PGlite, schema }) as unknown as Database

/** Stands in for `@/db/client`. */
export const getDb = (): Database => db

let alone: PGlite
let together: PGlite
/** Every row Birch and Willow has. */
let theirs: string[]
/** The headers each of Larch's people sends once signed in. */
let signedIn: ReadonlyMap<string, Headers>
/** Every row Larch has, sessions included. */
let ours: string[]
/** How many random values have been drawn, and how many had been once both were filled. */
let drawn = 0
let drawnAtStart = 0

/**
 * Fills both databases. `signIn` starts a session for each person and answers
 * with the headers that carry it; both databases then know those sessions.
 */
export async function openInstitutions(
  people: readonly string[],
  signIn: (userId: string) => Promise<Headers>,
): Promise<void> {
  // The same instant and the same random values in both, or every new row would differ.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(NOW) })
  vi.spyOn(crypto, 'randomUUID').mockImplementation(
    () => `00000000-0000-4000-8000-${String(++drawn).padStart(12, '0')}`,
  )
  vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
    if (ArrayBuffer.isView(array)) {
      new Uint8Array(array.buffer, array.byteOffset, array.byteLength).fill(++drawn)
    }
    return array
  })

  alone = new PGlite()
  await migrate(drizzle(alone), { migrationsFolder: 'src/db/migrations' })
  together = (await alone.clone()) as PGlite

  current = alone
  await load(db, larch)
  const headers = new Map<string, Headers>()
  for (const id of people) headers.set(id, await signIn(id))
  signedIn = headers
  ours = await everyRow()
  const accounts = await db.select().from(schema.accounts)
  const sessions = await db.select().from(schema.sessions)

  current = together
  // First, so that a query with no order comes across these before Larch's.
  await load(db, birchAndWillow)
  theirs = await everyRow()
  await load(db, larch)
  await db.insert(schema.accounts).values(accounts)
  await db.insert(schema.sessions).values(sessions)
  drawnAtStart = drawn
}

async function everyRow(): Promise<string[]> {
  const each = TABLES.map((table) => {
    const { name } = getTableConfig(table)
    return `select '${name} ' || to_jsonb(r)::text as row from "${name}" r`
  })
  const { rows } = await current.query<{ row: string }>(each.join(' union all '))
  return rows.map(({ row }) => row)
}

/** Every row in the database that holds both institutions, and whose it is, table by table. */
export async function rowsOfBoth(table: PgTable): Promise<{ row: Row; isTheirs: boolean }[]> {
  current = together
  const { name } = getTableConfig(table)
  const mark = new Set(theirs)
  const { rows } = await current.query<{ row: Row; text: string }>(
    `select to_jsonb(r) as row, '${name} ' || to_jsonb(r)::text as text from "${name}" r`,
  )
  return rows.map(({ row, text }) => ({ row, isTheirs: mark.has(text) }))
}
export type Row = Record<string, unknown>

/** One of Larch's rows as a query returns it, without that counting as the operation's reading. */
export async function rowOf<T extends PgTable>(table: T, id: string): Promise<T['$inferSelect']> {
  const before = trace
  trace = []
  const key = (getTableColumns(table) as Record<string, PgColumn>).id!
  const [row] = await db
    .select()
    .from(table as PgTable)
    .where(eq(key, id))
  trace = before
  return row as T['$inferSelect']
}

const isRow = (line: string) => /^[[{]/.test(line)

type Run = { outcome: unknown; trace: string[]; after: string[] }

async function run(where: PGlite, work: () => Promise<unknown>): Promise<Run> {
  current = where
  trace = []
  drawn = drawnAtStart
  await current.exec('begin')
  try {
    const outcome = await outcomeOf(work)
    return { outcome, trace: trace.sort(), after: await everyRow() }
  } finally {
    await current.exec('rollback')
  }
}

/** What came of it, in a form that can be compared. */
async function outcomeOf(work: () => Promise<unknown>): Promise<unknown> {
  try {
    const value = await work()
    if (value instanceof Response) {
      const headers = Object.fromEntries(value.headers)
      return { httpStatus: value.status, headers, body: await value.text() }
    }
    // A page is drawn from what it read, which is compared already.
    return isValidElement(value) ? 'a page' : value
  } catch (error) {
    if (!(error instanceof Error)) throw error
    // A redirect and a missing page are thrown, and say which in their digest.
    return { threw: 'digest' in error ? String(error.digest) : error.message }
  }
}

/** Whether an answer says no. Sending someone to another page is an answer. */
function isRefusal(outcome: unknown): boolean {
  if (outcome === null || outcome === false) return true
  if (typeof outcome !== 'object') return false
  if ('threw' in outcome) return !String(outcome.threw).startsWith('NEXT_REDIRECT')
  return (
    ('error' in outcome && Boolean(outcome.error)) ||
    ('ok' in outcome && outcome.ok === false) ||
    ('httpStatus' in outcome && outcome.httpStatus !== 200)
  )
}

/** What is in `a` and not in `b`, counting repeats. */
function without(a: readonly string[], b: readonly string[]): string[] {
  const left = new Map<string, number>()
  for (const each of b) left.set(each, (left.get(each) ?? 0) + 1)
  return a.filter((each) => {
    const n = left.get(each) ?? 0
    if (n > 0) left.set(each, n - 1)
    return n === 0
  })
}

/** Each of Larch's ids and addresses, with Birch and Willow's of the same kind. */
const counterparts = new Map<string, readonly string[]>()
for (const [table, list] of larch.rows) {
  const theirRows = birchAndWillow.rows.find(([other]) => other === table)?.[1] ?? []
  for (const field of ['id', 'email']) {
    for (const row of list) {
      if (typeof row[field] !== 'string') continue
      counterparts.set(
        row[field],
        theirRows.map((r) => String(r[field])),
      )
    }
  }
}
const LARCHES = new RegExp(
  [...counterparts.keys()]
    // The longest first: one id can begin with another.
    .sort((a, b) => b.length - a.length)
    .map((id) => id.replaceAll('.', '\\.'))
    .join('|'),
  'g',
)

/** The same input with each of Larch's ids replaced: one at a time by each of theirs, then all. */
export function foreignVersions(input: Input): Input[] {
  const text = JSON.stringify(input)
  const ids = [...new Set(text.match(LARCHES) ?? [])]
  const swap = (choose: (id: string) => string): Input =>
    JSON.parse(text.replace(LARCHES, (id) => JSON.stringify(choose(id)).slice(1, -1)))
  const one = ids.flatMap((id) =>
    counterparts.get(id)!.map((other) => swap((at) => (at === id ? other : at))),
  )
  return ids.length > 1 ? [...one, swap((id) => counterparts.get(id)![0]!)] : one
}

/** Whoever is asking, for whatever stands in for the request. */
export const request = { headers: new Headers() }

/** Everything that went differently because Birch and Willow exists, in words. */
export async function crossings(operation: Case): Promise<string[]> {
  const found: string[] = []
  for (const person of operation.as) {
    const headers = signedIn.get(person)
    if (!headers) throw new Error(`${person} never signed in`)
    request.headers = headers
    current = alone
    const user = await rowOf(schema.users, person)
    const asked = typeof operation.sends === 'function' ? operation.sends(user) : operation.sends
    const own = asked ?? {}
    for (const sent of [own, ...foreignVersions(own)]) {
      const work = () => operation.call(user, { ...operation.given, ...sent })
      const expected = await run(alone, work)
      const actual = await run(together, work)
      const says = (what: string) =>
        found.push(`${person} sending ${JSON.stringify(sent)} ${what}`.slice(0, 500))

      if (sent === own) {
        // Refused or idle, it would prove nothing.
        if (isRefusal(expected.outcome)) says(`was refused: ${inspect(expected.outcome)}`)
        const changed = !isDeepStrictEqual(expected.after.sort(), ours.sort())
        const read = expected.trace.some(isRow)
        if (operation.writes ? !changed : !changed && !read) says('did nothing')
      }

      if (!isDeepStrictEqual(actual.outcome, expected.outcome)) {
        says(`was answered ${inspect(actual.outcome)} and not ${inspect(expected.outcome)}`)
      }
      if (!operation.readsAll) {
        const more = without(actual.trace, expected.trace)
        // A foreign row says it best. Without one, it is what was asked that differs.
        const rows = more.filter(isRow)
        for (const row of rows.length > 0 ? rows : more) says(`read ${row}`)
        if (more.length === 0) {
          for (const row of without(expected.trace, actual.trace)) says(`missed ${row}`)
        }
      }
      const left = without(actual.after, theirs)
      for (const row of without(theirs, actual.after)) says(`changed or deleted ${row}`)
      for (const row of without(left, expected.after)) says(`left behind ${row}`)
      for (const row of without(expected.after, left)) says(`failed to leave ${row}`)
    }
  }
  return found
}
