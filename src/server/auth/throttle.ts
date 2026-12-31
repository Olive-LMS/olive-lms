import { createHash } from 'node:crypto'
import { eq, lt, sql } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { signInAttempts } from '@/db/schema'

export const MAX_ATTEMPTS = 10
export const WINDOW_MINUTES = 15

const keyFor = (email: string) => createHash('sha256').update(email.toLowerCase()).digest('hex')

/**
 * Counts one sign-in attempt and answers whether it may go ahead.
 *
 * Counted per address, known or not, so the answer says nothing about who has
 * an account. The count is one statement: attempts sent all at once are still
 * counted one by one.
 *
 * `now` is the real clock and never `OLIVE_NOW`, under which a window would
 * never close.
 */
export async function allowAttempt(email: string, now: Date): Promise<boolean> {
  const db = getDb()
  const cutoff = new Date(now.getTime() - WINDOW_MINUTES * 60_000).toISOString()

  await db.delete(signInAttempts).where(lt(signInAttempts.windowStartedAt, cutoff))
  const [row] = await db
    .insert(signInAttempts)
    .values({ key: keyFor(email), attempts: 1, windowStartedAt: now.toISOString() })
    .onConflictDoUpdate({
      target: signInAttempts.key,
      set: { attempts: sql`${signInAttempts.attempts} + 1` },
    })
    .returning({ attempts: signInAttempts.attempts })
  return row!.attempts <= MAX_ATTEMPTS
}

/** Forgets the count after a success, so ordinary use never adds up to a lockout. */
export async function clearAttempts(email: string): Promise<void> {
  await getDb()
    .delete(signInAttempts)
    .where(eq(signInAttempts.key, keyFor(email)))
}
