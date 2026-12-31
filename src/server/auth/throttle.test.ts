import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { signInAttempts } from '@/db/schema'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { allowAttempt, clearAttempts, MAX_ATTEMPTS, WINDOW_MINUTES } from './throttle'

vi.mock('@/db/client', () => import('@/test/db'))
beforeAll(migrateDatabase)
beforeEach(emptyDatabase)

const start = new Date('2026-05-20T10:00:00.000Z')
const later = (minutes: number) => new Date(start.getTime() + minutes * 60_000)

async function useUp(email: string) {
  for (let i = 0; i < MAX_ATTEMPTS; i++) expect(await allowAttempt(email, start)).toBe(true)
}

describe('allowAttempt', () => {
  it('stops an address after the limit and leaves others alone', async () => {
    await useUp('a@olive.test')
    expect(await allowAttempt('a@olive.test', start)).toBe(false)
    expect(await allowAttempt('b@olive.test', start)).toBe(true)
  })

  it('counts one address however it is capitalised', async () => {
    await useUp('a@olive.test')
    expect(await allowAttempt('A@Olive.test', start)).toBe(false)
  })

  it('counts attempts sent all at once', async () => {
    const answers = await Promise.all(
      Array.from({ length: MAX_ATTEMPTS + 5 }, () => allowAttempt('a@olive.test', start)),
    )
    expect(answers.filter(Boolean)).toHaveLength(MAX_ATTEMPTS)
  })

  it('opens again when the window has passed, not before', async () => {
    await useUp('a@olive.test')
    expect(await allowAttempt('a@olive.test', later(WINDOW_MINUTES - 1))).toBe(false)
    expect(await allowAttempt('a@olive.test', later(WINDOW_MINUTES + 1))).toBe(true)
  })

  it('starts over after a success', async () => {
    await useUp('a@olive.test')
    await clearAttempts('a@olive.test')
    expect(await allowAttempt('a@olive.test', start)).toBe(true)
  })

  it('never stores what was typed', async () => {
    await allowAttempt('a@olive.test', start)
    const [row] = await getDb().select().from(signInAttempts)
    expect(row!.key).toMatch(/^[0-9a-f]{64}$/)
  })
})
