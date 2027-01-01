// @vitest-environment node
import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { users } from '@/db/schema'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { recordSeen, SEEN_EVERY_MINUTES } from './last-seen'

vi.mock('@/db/client', () => import('@/test/db'))
beforeAll(migrateDatabase)
beforeEach(async () => {
  await emptyDatabase()
  await loadDemo(getDb())
})

const START = '2026-05-20T23:51:07.250Z'
const after = (ms: number) => new Date(Date.parse(START) + ms).toISOString()
const INTERVAL = SEEN_EVERY_MINUTES * 60_000

const donna = async () => {
  const [row] = await getDb().select().from(users).where(eq(users.id, 'usr_donna'))
  return row!
}

describe('recordSeen', () => {
  it('writes the first visit, for that person alone', async () => {
    const before = await donna()
    expect(before.lastSeenAt).toBeNull()
    await recordSeen(before, START)
    expect(await donna()).toEqual({ ...before, lastSeenAt: START })
    expect(await getDb().$count(users, eq(users.lastSeenAt, START))).toBe(1)
  })

  it('writes again once the interval has passed, and not before', async () => {
    await recordSeen(await donna(), START)
    await recordSeen(await donna(), after(INTERVAL - 1))
    expect((await donna()).lastSeenAt).toBe(START)
    await recordSeen(await donna(), after(INTERVAL))
    expect((await donna()).lastSeenAt).toBe(after(INTERVAL))
  })

  it('sends the database nothing inside the interval', async () => {
    await recordSeen(await donna(), START)
    const row = await donna()
    const update = vi.spyOn(getDb(), 'update')
    await recordSeen(row, after(INTERVAL - 1))
    expect(update).not.toHaveBeenCalled()
    await recordSeen(row, after(INTERVAL))
    expect(update).toHaveBeenCalledTimes(1)
    update.mockRestore()
  })

  it('writes once for requests that arrive together', async () => {
    const stale = await donna()
    await recordSeen(stale, START)
    await recordSeen(stale, after(40))
    expect((await donna()).lastSeenAt).toBe(START)
  })
})
