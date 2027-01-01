const MONTH_ABBREVIATIONS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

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

/** `1 min`, `2 mins`: the unit is singular for a count of exactly one. */
function count(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? '' : 's'}`
}

/** A duration as prose: `40 min`, `1 hr`, `1 hr 30 mins`. */
export function formatDurationLabel(seconds: number): string {
  const totalMinutes = Math.round(Math.max(0, seconds) / 60)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return `${minutes} min`
  if (minutes === 0) return `${hours} hr`
  return `${hours} hr ${count(minutes, 'min')}`
}

/**
 * How long ago `iso` was, relative to `now` rather than the system clock — the
 * same pair of instants must produce the same label wherever this runs. Past
 * the first day, the answer depends on which calendar day each instant falls
 * on, so both are read through `getUTC*` fields, never the local-time ones:
 * a formatter that consulted local time would put "Yesterday" on a different
 * real day depending on which side of midnight the reader's timezone sits.
 */
export function formatRelative(iso: string, now: string): string {
  const then = new Date(iso)
  const current = new Date(now)
  const diffMs = Math.max(0, current.getTime() - then.getTime())
  const diffMinutes = Math.floor(diffMs / MINUTE_MS)
  if (diffMinutes < 1) return 'Just now'
  if (diffMinutes < 60) return `${count(diffMinutes, 'min')} ago`

  const diffHours = Math.floor(diffMs / HOUR_MS)
  if (diffHours < 24) return `${count(diffHours, 'hour')} ago`

  const utcDay = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  const diffDays = Math.round((utcDay(current) - utcDay(then)) / DAY_MS)
  return diffDays === 1 ? 'Yesterday' : `${diffDays} days ago`
}

/**
 * A calendar event's start time: `7pm, 18 May`. Every field comes from a
 * `getUTC*` accessor, so the label is identical no matter the server's or the
 * reader's local timezone — the fixtures store instants in UTC, and reading
 * them back through local getters would render a different hour, and
 * sometimes a different day, depending on where the code runs.
 */
export function formatEventTime(iso: string): string {
  const d = new Date(iso)
  const hours24 = d.getUTCHours()
  const minutes = d.getUTCMinutes()
  const period = hours24 < 12 ? 'am' : 'pm'
  const hours12 = hours24 % 12 || 12
  const time =
    minutes === 0
      ? `${hours12}${period}`
      : `${hours12}:${String(minutes).padStart(2, '0')}${period}`
  return `${time}, ${d.getUTCDate()} ${MONTH_ABBREVIATIONS[d.getUTCMonth()]}`
}

/**
 * A deadline or a receipt: `Wed 20 May, 11:59pm UTC`. Names its zone, because
 * the reader's own clock can be on another day.
 */
export function formatDeadline(iso: string): string {
  const [time, date] = formatEventTime(iso).split(', ')
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(iso).getUTCDay()]
  return `${weekday} ${date}, ${time} UTC`
}

/**
 * Which week of the term `now` falls in, and that week's date span:
 * `Week 7 · May 18–24`. Weeks run Monday–Sunday from the term's start date.
 * `termStartsOn` is a bare date with no time-of-day, so it is parsed as UTC
 * midnight rather than local midnight, and every field pulled from either
 * date is a `getUTC*` accessor — reading it through local time could shift
 * which calendar day the term start, or `now`, lands on.
 */
export function formatWeekLabel(termStartsOn: string, now: string): string {
  const start = new Date(`${termStartsOn}T00:00:00.000Z`)
  const current = new Date(now)
  const startDayMs = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())
  const nowDayMs = Date.UTC(current.getUTCFullYear(), current.getUTCMonth(), current.getUTCDate())
  const diffDays = Math.floor((nowDayMs - startDayMs) / DAY_MS)
  const weekIndex = Math.floor(diffDays / 7)
  const weekStartMs = startDayMs + weekIndex * 7 * DAY_MS
  const weekEndMs = weekStartMs + 6 * DAY_MS

  return `Week ${weekIndex + 1} · ${formatDateSpan(weekStartMs, weekEndMs)}`
}

/** `May 18–24`, or `May 25–Jun 1` across a month boundary. Both ends are days in UTC. */
export function formatDateSpan(startMs: number, endMs: number): string {
  const weekStart = new Date(startMs)
  const weekEnd = new Date(endMs)
  const startLabel = `${MONTH_ABBREVIATIONS[weekStart.getUTCMonth()]} ${weekStart.getUTCDate()}`
  const endLabel =
    weekStart.getUTCMonth() === weekEnd.getUTCMonth()
      ? `${weekEnd.getUTCDate()}`
      : `${MONTH_ABBREVIATIONS[weekEnd.getUTCMonth()]} ${weekEnd.getUTCDate()}`

  return `${startLabel}–${endLabel}`
}
