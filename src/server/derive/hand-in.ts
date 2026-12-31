import type { Assignment } from '@/fixtures/types'

type Rules = Pick<Assignment, 'latePolicy' | 'lateUntil' | 'maxAttempts'> & { dueAt: string }

const MINUTE_MS = 60_000

/** A deadline is shown to the minute, so the whole of that minute is in time. */
const isPast = (at: string, deadline: string) => Date.parse(at) >= Date.parse(deadline) + MINUTE_MS

export const isLate = (submittedAt: string, dueAt: string): boolean => isPast(submittedAt, dueAt)

/** The last moment work is taken, or null when it always is. */
export function closesAt({ latePolicy, lateUntil, dueAt }: Rules): string | null {
  if (latePolicy === 'accept') return null
  // A due date moved past the late date keeps the time it promises.
  return latePolicy === 'until' && lateUntil && lateUntil > dueAt ? lateUntil : dueAt
}

export type HandInWindow = {
  /** Why nothing more can be handed in, or null while something can. */
  closed: 'time' | 'attempts' | null
  /** Null when there is no limit. */
  attemptsLeft: number | null
}

export function handInWindow(rules: Rules, attemptsMade: number, now: string): HandInWindow {
  const deadline = closesAt(rules)
  const attemptsLeft =
    rules.maxAttempts === null ? null : Math.max(0, rules.maxAttempts - attemptsMade)
  if (deadline !== null && isPast(now, deadline)) return { closed: 'time', attemptsLeft }
  return { closed: attemptsLeft === 0 ? 'attempts' : null, attemptsLeft }
}

export type HandInStatus = 'marked' | 'handed-in' | 'missing' | 'to-do'

/** Where one student stands with one assignment, in the order that matters to them. */
export function handInStatus(
  { isMarked, attemptsMade, dueAt }: { isMarked: boolean; attemptsMade: number; dueAt: string },
  now: string,
): HandInStatus {
  if (isMarked) return 'marked'
  if (attemptsMade > 0) return 'handed-in'
  return isPast(now, dueAt) ? 'missing' : 'to-do'
}
