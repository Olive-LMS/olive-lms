import { addDays, dayOf, daysBetween } from './zoned-time'

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS

/** A duration as a clock readout: `1:18:00` once it runs past an hour, `21:00` under one. */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const paddedMinutes = String(minutes).padStart(2, '0')
  const paddedSeconds = String(secs).padStart(2, '0')
  return hours > 0 ? `${hours}:${paddedMinutes}:${paddedSeconds}` : `${minutes}:${paddedSeconds}`
}

/**
 * A timestamp as it appears beside a transcript line or a note: `00:12`.
 *
 * Zero-padded below an hour, unlike the player clock — a transcript is a
 * column of aligned timestamps and the ragged edge reads as a defect.
 */
export function formatCueTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const paddedMinutes = String(minutes).padStart(2, '0')
  const paddedSeconds = String(secs).padStart(2, '0')
  return hours > 0
    ? `${hours}:${paddedMinutes}:${paddedSeconds}`
    : `${paddedMinutes}:${paddedSeconds}`
}

/** What the message `common.duration` says in words: `40 min`, `1 hr 30 mins`. */
export function durationParts(seconds: number): { hours: number; minutes: number } {
  const totalMinutes = Math.round(Math.max(0, seconds) / 60)
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 }
}

/** What the message `common.ago` says in words: `Just now`, `5 mins ago`, `Yesterday`. */
export type Ago = { unit: 'now' | 'minute' | 'hour' | 'yesterday' | 'day'; count: number }

/**
 * How long ago `iso` was, relative to `now` rather than the system clock — the
 * same pair of instants must produce the same answer wherever this runs. Past
 * the first 24 hours the answer counts days on the institution's calendar. A
 * day on which the clocks go back is 25 hours long, so 24 of them can pass
 * without the day changing.
 */
export function timeSince(iso: string, now: string, timeZone: string): Ago {
  const diffMs = Math.max(0, Date.parse(now) - Date.parse(iso))
  const diffMinutes = Math.floor(diffMs / MINUTE_MS)
  if (diffMinutes < 1) return { unit: 'now', count: 0 }
  if (diffMinutes < 60) return { unit: 'minute', count: diffMinutes }

  const diffHours = Math.floor(diffMs / HOUR_MS)
  const diffDays = daysBetween(dayOf(iso, timeZone), dayOf(now, timeZone))
  if (diffHours < 24 || diffDays === 0) return { unit: 'hour', count: diffHours }
  return { unit: diffDays === 1 ? 'yesterday' : 'day', count: diffDays }
}

/** Which week of a term a day is in, counting from 1. Weeks run from the day the term starts. */
export function weekOfTerm(
  termStartsOn: string,
  day: string,
): { number: number; firstDay: string } {
  const weeks = Math.floor(daysBetween(termStartsOn, day) / 7)
  return { number: weeks + 1, firstDay: addDays(termStartsOn, weeks * 7) }
}
