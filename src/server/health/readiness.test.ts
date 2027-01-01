// @vitest-environment node
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { sql } from 'drizzle-orm'
import { GET as live } from '@/app/api/health/live/route'
import { GET as ready } from '@/app/api/health/ready/route'
import { getDb, migrateDatabase } from '@/test/db'
import { CHECK_TIMEOUT_MS, checkReadiness } from './readiness'

const database = vi.hoisted(() => ({ getDb: vi.fn() }))
vi.mock('@/db/client', () => database)
const storage = vi.hoisted(() => ({ put: vi.fn(), delete: vi.fn() }))
vi.mock('@/server/adapters/storage', () => ({ getStorage: () => storage }))

/** What a driver says when it cannot get in, which no answer may repeat. */
const SECRET = 'password authentication failed for postgres://olive:hunter2@db.internal:5432'
const broken = () => Promise.reject(new Error(SECRET))
const never = () => new Promise<never>(() => {})

/** The status, the caching and the body of an answer. */
async function answer(handler: () => Response | Promise<Response>) {
  const response = await handler()
  return [response.status, response.headers.get('cache-control'), await response.text()]
}
const unready = (...failed: string[]) => [
  503,
  'no-store',
  JSON.stringify({ status: 'unready', failed }),
]

beforeAll(migrateDatabase)
beforeEach(() => {
  database.getDb.mockReset().mockImplementation(getDb)
  storage.put.mockReset().mockResolvedValue(undefined)
  storage.delete.mockReset().mockResolvedValue(undefined)
})
afterEach(() => void vi.useRealTimers())

describe('liveness', () => {
  it('answers without touching the database or storage', async () => {
    database.getDb.mockImplementation(() => {
      throw new Error(SECRET)
    })
    storage.put.mockImplementation(broken)

    expect(await answer(live)).toEqual([200, 'no-store', '{"status":"alive"}'])
    expect(database.getDb).not.toHaveBeenCalled()
    expect(storage.put).not.toHaveBeenCalled()
  })
})

describe('readiness', () => {
  it('is 200 when every check passes, and leaves nothing in storage', async () => {
    expect(await answer(ready)).toEqual([200, 'no-store', '{"status":"ready"}'])
    const [key] = storage.put.mock.calls[0]
    expect(key).toMatch(/^health_[\w-]+$/)
    expect(storage.delete).toHaveBeenCalledExactlyOnceWith(key)
  })

  it('names a database that does not answer, and says nothing of why', async () => {
    database.getDb.mockReturnValue({ execute: broken, select: () => ({ from: broken }) })

    expect(await answer(ready)).toEqual(unready('database'))
  })

  it('names the database when its settings cannot be read', async () => {
    database.getDb.mockImplementation(() => {
      throw new Error(SECRET)
    })

    expect(await answer(ready)).toEqual(unready('database'))
  })

  it.each(['put', 'delete'] as const)('names storage that refuses to %s', async (step) => {
    storage[step].mockImplementation(broken)

    expect(await answer(ready)).toEqual(unready('storage'))
  })

  it('names every check that fails', async () => {
    database.getDb.mockReturnValue({ execute: broken })
    storage.put.mockImplementation(broken)

    expect(await answer(ready)).toEqual(unready('database', 'storage'))
  })

  it.each([
    ['a newer release has migrated', 'insert'],
    ['lacks a migration', 'delete'],
  ])('names the migrations of a database that %s', async (_, change) => {
    const table = sql`drizzle.__drizzle_migrations`
    await getDb()
      .transaction(async (tx) => {
        await tx.execute(
          change === 'insert'
            ? sql`insert into ${table} (hash, created_at) select 'newer', max(created_at) + 1 from ${table}`
            : sql`delete from ${table} where created_at = (select max(created_at) from ${table})`,
        )
        database.getDb.mockReturnValue(tx)
        expect(await answer(ready)).toEqual(unready('migrations'))
        tx.rollback()
      })
      .catch((error: Error) => expect(error.message).toContain('Rollback'))
  })

  it.each([
    ['database', () => database.getDb.mockReturnValue({ execute: never })],
    [
      'migrations',
      () =>
        database.getDb.mockReturnValue({
          execute: async () => [],
          select: () => ({ from: () => ({ catch: never }) }),
        }),
    ],
    ['storage', () => storage.put.mockImplementation(never)],
  ])('gives up on %s that never answers', async (check, hang) => {
    vi.useFakeTimers()
    hang()
    let failed: string[] | undefined
    void checkReadiness().then((found) => (failed = found))

    await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS - 1)
    expect(failed).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1)
    await vi.waitFor(() => expect(failed).toEqual([check]))
  })

  it('checks once for requests that arrive together, and again for a later one', async () => {
    await Promise.all([checkReadiness(), checkReadiness()])
    expect(storage.put).toHaveBeenCalledOnce()

    await checkReadiness()
    expect(storage.put).toHaveBeenCalledTimes(2)
  })
})
