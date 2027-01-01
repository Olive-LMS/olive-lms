import { inArray } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { terms } from '@/db/schema'
import type { Course, Term } from '@/fixtures/types'
import { dayOf } from '@/lib/zoned-time'

/**
 * The term a learner's screens are labelled with: the one under way among
 * their courses, or else the latest to have started, or else the next to
 * start. Null for someone enrolled in nothing.
 */
export async function currentTerm(
  courses: readonly Course[],
  now: string,
  timeZone: string,
): Promise<Term | null> {
  if (courses.length === 0) return null
  const rows = await getDb()
    .select()
    .from(terms)
    .where(inArray(terms.id, [...new Set(courses.map((c) => c.termId))]))
  return pickTerm(rows, now, timeZone)
}

export function pickTerm(terms: readonly Term[], now: string, timeZone: string): Term | null {
  const today = dayOf(now, timeZone)
  const byStart = [...terms].sort((a, b) => a.startsOn.localeCompare(b.startsOn))
  const started = byStart.filter((t) => t.startsOn <= today)
  return (
    started.filter((t) => isWithin(t, now, timeZone)).at(-1) ?? started.at(-1) ?? byStart[0] ?? null
  )
}

/** Whether `now` falls on one of the term's own days, the last one included. */
export function isWithin(term: Term, now: string, timeZone: string): boolean {
  const today = dayOf(now, timeZone)
  return term.startsOn <= today && today <= term.endsOn
}
