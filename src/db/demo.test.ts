import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { verifyPassword } from 'better-auth/crypto'
import { REFERENCE_NOW } from '@/fixtures/now'
import { users as people } from '@/fixtures/users'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { clearDemo, demoShift, loadDemo } from './demo'
import { accounts, courses, organizations, terms, users } from './schema'

describe('demoShift', () => {
  it('moves nothing at the instant the demo is written around', () => {
    expect(demoShift(REFERENCE_NOW).instant(REFERENCE_NOW)).toBe(REFERENCE_NOW)
  })

  it('keeps the weekday and the time of day', () => {
    // A Sunday, the last day of its week: the demo's Wednesday lands four days earlier.
    const shift = demoShift('2027-01-03T23:00:00.000Z')
    expect(shift.instant(REFERENCE_NOW)).toBe('2026-12-30T10:00:00.000Z')
    expect(shift.day('2026-05-20')).toBe('2026-12-30')
  })

  it('moves back as well as forward', () => {
    expect(demoShift('2026-05-17T00:00:00.000Z').instant(REFERENCE_NOW)).toBe(
      '2026-05-13T10:00:00.000Z',
    )
  })
})

// Each of these fills a Postgres running in this process with the whole demo,
// and the first also hashes a password and checks it twice. That work is what is
// under test, and on a busy machine it outlasts the default.
describe('loading and clearing', { timeout: 30_000 }, () => {
  beforeAll(migrateDatabase)
  beforeEach(emptyDatabase)

  it('gives every account the password it was asked to', async () => {
    await loadDemo(getDb(), { password: 'a-password-to-check' })
    const rows = await getDb().select().from(accounts)
    expect(rows.map((r) => r.userId).sort()).toEqual(people.map((p) => p.id).sort())
    const hash = rows[0]!.password!
    expect(await verifyPassword({ hash, password: 'a-password-to-check' })).toBe(true)
    expect(await verifyPassword({ hash, password: 'something-else' })).toBe(false)
  })

  it('lets nobody sign in when no password was given', async () => {
    await loadDemo(getDb())
    expect(await getDb().select().from(accounts)).toEqual([])
  })

  it('can be loaded again after being cleared', async () => {
    await loadDemo(getDb())
    const before = await getDb().$count(courses)
    await clearDemo(getDb())
    expect(await getDb().$count(users)).toBe(0)
    await loadDemo(getDb(), { now: '2026-05-27T10:00:00.000Z' })
    expect(await getDb().$count(courses)).toBe(before)
  })

  it('refuses to clear a database another institution lives in', async () => {
    await loadDemo(getDb())
    const [real] = await getDb()
      .insert(organizations)
      .values({ name: 'Real College', slug: 'real-college' })
      .returning()
    await getDb()
      .insert(terms)
      .values({ orgId: real!.id, name: 'T', startsOn: '2026-01-01', endsOn: '2026-02-01' })

    await expect(clearDemo(getDb())).rejects.toThrow(/real-college/)
    expect(await getDb().$count(courses)).toBeGreaterThan(0)
    expect(await getDb().$count(terms, eq(terms.orgId, real!.id))).toBe(1)
  })
})
