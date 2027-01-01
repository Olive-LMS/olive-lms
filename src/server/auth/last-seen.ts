import { and, eq, isNull, lte, or } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { users } from '@/db/schema'

export const SEEN_EVERY_MINUTES = 15

/**
 * Notes that somebody is using Olive, at most once in `SEEN_EVERY_MINUTES`.
 *
 * `person` is the row the session check has already read, so a request inside
 * the interval costs no statement. The interval is in the `where` as well, so
 * that of several requests arriving together one writes.
 */
export async function recordSeen(
  person: { id: string; lastSeenAt?: string | null },
  now: string,
): Promise<void> {
  const due = new Date(Date.parse(now) - SEEN_EVERY_MINUTES * 60_000).toISOString()
  if (person.lastSeenAt && person.lastSeenAt > due) return
  await getDb()
    .update(users)
    .set({ lastSeenAt: now })
    .where(and(eq(users.id, person.id), or(isNull(users.lastSeenAt), lte(users.lastSeenAt, due))))
}
