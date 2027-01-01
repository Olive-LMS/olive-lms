// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { organizations, terms } from '@/db/schema'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { say } from '@/test/messages'
import type { Actor, MessageKey, MessageValues, Refusal, Result } from './operation'
import { addTerm, updateTerm, type Term } from './terms'

vi.mock('@/db/client', () => import('@/test/db'))

const NOW = '2026-05-21T23:47:13.000Z'
const LATER = '2026-05-22T00:03:41.000Z'
const AUTUMN = { name: 'Autumn', startsOn: '2026-09-07', endsOn: '2026-12-18' }

type Details = Parameters<typeof addTerm>[1]
let people: Actor[]
const person = (id: string) => people.find((p) => p.id === id)!
const add = (input: Partial<Details> = {}, as = 'usr_tomas') =>
  addTerm(person(as), { ...AUTUMN, ...input }, NOW)
const change = (termId: string, input: Partial<Details> = {}, as = 'usr_tomas') =>
  updateTerm(person(as), { termId, ...AUTUMN, ...input }, LATER)

const everyTerm = () => getDb().select().from(terms).orderBy(terms.id)
const written = (result: Result<Term>): Term => {
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.refusal)}`)
  return result.value
}
const refuses = async (refusal: Refusal, attempt: () => Promise<Result<unknown>>) => {
  const before = await everyTerm()
  expect(await attempt()).toEqual({ ok: false, refusal })
  expect(await everyTerm()).toEqual(before)
  // Throws when the sentence has a gap the refusal does not fill.
  if (refusal.message) say(refusal.message, refusal.values)
}

beforeAll(migrateDatabase)
beforeEach(async () => {
  await emptyDatabase()
  await loadDemo(getDb())
  people = await getDb().query.users.findMany()
})

describe('a term', () => {
  it('is added to the actor’s institution', async () => {
    const before = await everyTerm()
    const term = written(await add({ name: '  Autumn ' }))
    const { orgId } = person('usr_tomas')
    expect(term).toEqual({ id: term.id, orgId, ...AUTUMN, createdAt: NOW })
    expect((await everyTerm()).filter((t) => t.id !== term.id)).toEqual(before)
  })

  it('is changed without touching another', async () => {
    const [spring] = await everyTerm()
    const autumn = written(await add())
    const fall = written(await change(autumn.id, { name: 'Fall', endsOn: '2026-09-07' }))
    expect(fall).toEqual({ ...autumn, name: 'Fall', endsOn: '2026-09-07' })
    expect(await everyTerm()).toEqual(expect.arrayContaining([spring, fall]))
  })

  it.each<[string, Partial<Details>, MessageKey, MessageValues?]>([
    ['no name', { name: ' \t' }, 'terms.name'],
    ['too long a name', { name: 'x'.repeat(201) }, 'terms.nameTooLong', { maximum: 200 }],
    ['a day no month has', { startsOn: '2026-02-30' }, 'terms.startsOn'],
    ['no last day', { endsOn: '' }, 'terms.endsOn'],
    ['an end before its start', { endsOn: '2026-09-06' }, 'terms.backwards'],
  ])('is refused with %s', async (_what, input, message, values) => {
    const [term] = await everyTerm()
    await refuses({ code: 'invalid', message, values }, () => add(input))
    await refuses({ code: 'invalid', message, values }, () => change(term!.id, input))
  })

  it('has to be one of the institution’s own', async () => {
    const [other] = await getDb()
      .insert(organizations)
      .values({ name: 'Other', slug: 'other' })
      .returning()
    const [theirs] = await getDb()
      .insert(terms)
      .values({ orgId: other!.id, ...AUTUMN })
      .returning()
    const message = 'terms.gone'
    for (const termId of [theirs!.id, 'trm_nowhere']) {
      await refuses({ code: 'not_found', message }, () => change(termId))
    }
  })

  it('is nobody’s to add or change but an administrator’s', async () => {
    const [term] = await everyTerm()
    for (const as of ['usr_maya', 'usr_donna']) {
      for (const name of ['Autumn', '']) {
        await refuses({ code: 'not_found' }, () => add({ name }, as))
        await refuses({ code: 'not_found' }, () => change(term!.id, { name }, as))
      }
    }
  })
})
