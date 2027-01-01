// @vitest-environment node
import { eq, getTableName, is } from 'drizzle-orm'
import { PgTable } from 'drizzle-orm/pg-core'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_PASSWORD, loadDemo } from '@/db/demo'
import * as schema from '@/db/schema'
import type { AccountStatus } from '@/lib/account-status'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { deactivateAccount, reactivateAccount } from './accounts'
import type { Actor, MessageKey } from './operation'

vi.mock('@/db/client', () => import('@/test/db'))

const { organizations, sessions, users } = schema
const NOW = '2026-05-21T23:47:13.000Z'

const person = async (id: string) => {
  const [row] = await getDb().select().from(users).where(eq(users.id, id))
  return row!
}
const setStatus = (id: string, status: AccountStatus) =>
  getDb().update(users).set({ status }).where(eq(users.id, id))
const openSession = (userId: string, token: string) =>
  getDb()
    .insert(sessions)
    .values({ userId, token, expiresAt: new Date('2026-06-01T00:00:00.000Z') })
const openTokens = async () => (await getDb().select().from(sessions)).map((s) => s.token).sort()

/** Every row there is, except for the people and their sessions. */
const everythingElse = () =>
  Promise.all(
    Object.values(schema)
      .filter((table) => is(table, PgTable))
      .filter((table) => table !== users && table !== sessions)
      .map(async (table) => [
        getTableName(table),
        await getDb()
          .select()
          .from(table as PgTable),
      ]),
  )

let tomas: Actor

beforeAll(migrateDatabase)
beforeEach(async () => {
  await emptyDatabase()
  await loadDemo(getDb(), { password: DEMO_PASSWORD })
  tomas = await person('usr_tomas')
  await openSession('usr_donna', 'donna on a laptop')
  await openSession('usr_donna', 'donna on a phone')
  await openSession('usr_maya', 'maya')
})

const conflict = (message: MessageKey) => ({ ok: false, refusal: { code: 'conflict', message } })

describe('deactivating an account', () => {
  it('closes it, and ends every session it had and no other', async () => {
    const before = await person('usr_donna')
    const result = await deactivateAccount(tomas, { userId: 'usr_donna' }, NOW)
    const after = { ...before, status: 'deactivated', updatedAt: new Date(NOW) }
    expect(result).toEqual({ ok: true, value: after })
    expect(await person('usr_donna')).toEqual(after)
    expect((await person('usr_maya')).status).toBe('active')
    expect(await openTokens()).toEqual(['maya'])
  })

  it('leaves marks, submissions and everything else as they were', async () => {
    const before = await everythingElse()
    const rows = Object.fromEntries(before) as Record<string, { userId: string }[]>
    for (const table of ['grades', 'submissions', 'notes', 'enrollments', 'accounts']) {
      expect(
        rows[table]!.some((row) => row.userId === 'usr_donna'),
        table,
      ).toBe(true)
    }
    await deactivateAccount(tomas, { userId: 'usr_donna' }, NOW)
    expect(await everythingElse()).toEqual(before)
  })

  it.each(['invited', 'deactivated'] as const)('refuses one that is %s', async (status) => {
    await setStatus('usr_donna', status)
    const before = await person('usr_donna')
    expect(await deactivateAccount(tomas, { userId: 'usr_donna' }, NOW)).toEqual(
      conflict('people.deactivate.notActive'),
    )
    expect(await person('usr_donna')).toEqual(before)
  })

  it('refuses the administrator’s own', async () => {
    await openSession('usr_tomas', 'tomas')
    expect(await deactivateAccount(tomas, { userId: 'usr_tomas' }, NOW)).toEqual(
      conflict('people.deactivate.own'),
    )
    expect((await person('usr_tomas')).status).toBe('active')
    expect(await openTokens()).toContain('tomas')
  })

  it('leaves one of two administrators who deactivate each other', async () => {
    await getDb().update(users).set({ role: 'admin' }).where(eq(users.id, 'usr_anisha'))
    const anisha = await person('usr_anisha')
    const results = await Promise.all([
      deactivateAccount(tomas, { userId: 'usr_anisha' }, NOW),
      deactivateAccount(anisha, { userId: 'usr_tomas' }, NOW),
    ])
    expect(results.filter((result) => result.ok)).toHaveLength(1)
    expect(results).toContainEqual({ ok: false, refusal: { code: 'not_found' } })
  })
})

describe('reactivating an account', () => {
  it('opens it again, without bringing back a session', async () => {
    await deactivateAccount(tomas, { userId: 'usr_donna' }, NOW)
    await openSession('usr_donna', 'begun as the account closed')
    const closed = await person('usr_donna')

    const later = '2026-09-02T06:12:40.000Z'
    const result = await reactivateAccount(tomas, { userId: 'usr_donna' }, later)
    const after = { ...closed, status: 'active', updatedAt: new Date(later) }
    expect(result).toEqual({ ok: true, value: after })
    expect(await person('usr_donna')).toEqual(after)
    expect(await openTokens()).toEqual(['maya'])
  })

  it.each(['invited', 'active'] as const)('refuses one that is %s', async (status) => {
    await setStatus('usr_maya', status)
    const before = await person('usr_maya')
    expect(await reactivateAccount(tomas, { userId: 'usr_maya' }, NOW)).toEqual(
      conflict('people.reactivate.notDeactivated'),
    )
    expect(await person('usr_maya')).toEqual(before)
    expect(await openTokens()).toContain('maya')
  })
})

describe.each([
  ['deactivating', deactivateAccount, 'active'],
  ['reactivating', reactivateAccount, 'deactivated'],
] as const)('%s an account the actor may not manage', (_what, operation, status) => {
  const isUnknown = async (actor: Actor, userId: string) => {
    const before = await getDb().select().from(users).orderBy(users.id)
    expect(await operation(actor, { userId }, NOW)).toEqual({
      ok: false,
      refusal: { code: 'not_found' },
    })
    expect(await getDb().select().from(users).orderBy(users.id)).toEqual(before)
  }

  it('answers as if there were none', async () => {
    await setStatus('usr_donna', status)
    await isUnknown(tomas, 'usr_nobody')
    await isUnknown(await person('usr_maya'), 'usr_donna')
    await isUnknown(await person('usr_carl'), 'usr_donna')
  })

  it('answers the same about another institution’s', async () => {
    const [other] = await getDb()
      .insert(organizations)
      .values({ name: 'Elm School', slug: 'elm' })
      .returning()
    await getDb().insert(users).values({
      id: 'usr_elm',
      orgId: other!.id,
      name: 'Eli Elm',
      initials: 'EE',
      email: 'eli@elm.test',
      status,
    })
    await isUnknown(tomas, 'usr_elm')
  })
})
