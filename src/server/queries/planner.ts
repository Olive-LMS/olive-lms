import { asc, inArray } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { calendarEvents } from '@/db/schema'
import type { CalendarEvent, CalendarEventKind } from '@/fixtures/types'
import { formatEventTime } from '@/lib/format'
import { courseHref, lessonHref } from '@/lib/routes'
import { deriveNowLine, layoutDayEvents, type DayWindow } from '@/server/derive/day-layout'
import { enrolledCourses } from './enrollment'

const DAY_MS = 86_400_000

/** The grid the design draws: 8am through 6pm inclusive, 80px an hour. */
export const DAY_WINDOW = { startHour: 8, endHour: 18, hourPx: 80, gapPx: 10 } as const

/** The kinds the planner's single-select chip can filter to. Anything else falls back to `all`. */
const FILTERABLE = ['lecture', 'lab', 'exam'] as const
export type PlannerKind = 'all' | (typeof FILTERABLE)[number]

/**
 * `options.kind`, normalised to the value `getPlanner` actually filters by.
 * Exported so a page building a link back into the planner — the filter
 * chips, the Day/Week toggle — computes the same "which chip is active"
 * answer `getPlanner` already uses internally to build the events on
 * screen, rather than restating this rule a second time and risking the
 * two drifting apart. `PlannerView` itself carries the resolved `view` and
 * `dateIso` already; `kind` has no equivalent field there, because
 * `getPlanner` consumes it upstream, to build `dayEvents`/`weekDays`, with
 * no need to hand the normalised value back — a page reaching for it is a
 * second, independent caller with the same question.
 */
export function normalizePlannerKind(kind?: string): PlannerKind {
  return FILTERABLE.find((known) => known === kind) ?? 'all'
}

/** Monday to Friday. */
const SCHOOL_DAYS = 5

export type PlannerEvent = {
  id: string
  title: string
  kind: CalendarEventKind
  timeLabel: string
  courseCode: string
  href: string
  topPx: number
  heightPx: number
  column: number
  columnCount: number
}

export type PlannerWeekDay = {
  dateIso: string
  dayLabel: string
  dayOfMonth: number
  events: PlannerEvent[]
}

export type PlannerView = {
  view: 'day' | 'week'
  dateIso: string
  dayHeading: string
  /** The first and last day the week view shows, written out. */
  week: { start: string; end: string }
  hours: { hour: number; label: string; topPx: number }[]
  dayEvents: PlannerEvent[]
  weekDays: PlannerWeekDay[]
  nowLine: { topPx: number; timeLabel: string } | null
  /** Bare dates holding at least one event, for the calendar's dots. */
  eventDates: string[]
  gridHeightPx: number
}

/** The bare date an instant falls on, in UTC. Never local — see `formatEventTime`. */
const dateKey = (iso: string): string => iso.slice(0, 10)

/**
 * Whether `date` names a real calendar day rather than one `Date.parse`
 * silently rewrote. A NaN check alone is not enough: `Date.parse` never
 * throws on `'2026-02-30'` — it rolls forward to 2026-03-02, a real day
 * that simply isn't the one the string names — or on `'2026-05'`/`'2026'`,
 * where it fills in the missing day or month rather than rejecting the
 * omission. Each of those would pass a NaN-only guard and reach every
 * downstream consumer of `dateIso` — the heading, the grid, every link in
 * the view — built for a different day than the one the string claims.
 * Formatting the parsed instant back to a bare date and requiring it to
 * equal the string that arrived is what catches this: only a string that
 * already names the day it parses to survives the round trip, and a
 * genuine calendar day — 2028-02-29 included — always does.
 */
function isCalendarDate(date: string): boolean {
  const ms = Date.parse(`${date}T00:00:00.000Z`)
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === date
}

/**
 * `12pm`, `01pm`, `08am`. Zero-padded because the gutter is a column of
 * times and a ragged edge reads as a defect — the same reason
 * `formatCueTime` pads and `formatClock` does not.
 */
function hourLabel(hour: number): string {
  const period = hour < 12 ? 'am' : 'pm'
  return `${String(hour % 12 || 12).padStart(2, '0')}${period}`
}

/** `Wednesday, 20 May 2026`, every field read in UTC. */
function dayHeadingFor(dateIso: string): string {
  const d = new Date(`${dateIso}T00:00:00.000Z`)
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d)
}

/** The Monday of the week `dateIso` falls in. */
function mondayOf(dateIso: string): Date {
  const d = new Date(`${dateIso}T00:00:00.000Z`)
  const weekday = d.getUTCDay() // 0 = Sunday
  const back = weekday === 0 ? 6 : weekday - 1
  return new Date(d.getTime() - back * DAY_MS)
}

/**
 * A learner's planner: the day or week the design draws, filtered to at
 * most one event kind at a time, over the events their enrolled courses
 * schedule.
 *
 * `options.date` is the only untrusted input here — a URL query parameter —
 * and it is checked with `isCalendarDate` before it becomes `dateIso`. What
 * that check guarantees is narrower than "nothing malformed gets through":
 * it guarantees the day named by `dateIso` is the day the heading, the
 * grid, and every link in the view are actually built for. A weaker,
 * NaN-only check would still let a string like `'2026-02-30'` or `'2026-05'`
 * reach `dateIso` unchanged, because `Date.parse` rewrites both into a real
 * instant rather than refusing them — `layoutDayEvents` and `deriveNowLine`
 * would then compute a perfectly well-formed grid, just for a different day
 * than the one `dateIso` claims. That mismatch is worse than the case a
 * NaN-only check does catch (`layoutDayEvents`/`deriveNowLine` refusing to
 * compute at all against a window whose arithmetic doesn't resolve, and
 * returning `[]`/`null` rather than a result built from unusable dates): a
 * value that names one day while the screen shows another looks correct
 * where an empty grid at least looks broken.
 */
export async function getPlanner(
  userId: string,
  now: string,
  options: { view?: string; date?: string; kind?: string },
): Promise<PlannerView> {
  const view = options.view === 'week' ? 'week' : 'day'
  const kind = normalizePlannerKind(options.kind)

  // No further trimming: `isCalendarDate` only accepts a string that equals
  // its own bare-date round trip, which is exactly ten characters, and
  // `dateKey` produces ten by construction.
  const dateIso = options.date && isCalendarDate(options.date) ? options.date : dateKey(now)

  const codeByCourse = new Map((await enrolledCourses(userId)).map((c) => [c.id, c.code]))
  const mine = await getDb()
    .select()
    .from(calendarEvents)
    .where(inArray(calendarEvents.courseId, [...codeByCourse.keys()]))
    .orderBy(asc(calendarEvents.startsAt), asc(calendarEvents.id))
  const filtered = kind === 'all' ? mine : mine.filter((e) => e.kind === kind)

  const toPlannerEvents = (events: readonly CalendarEvent[], forDate: string): PlannerEvent[] => {
    const grid: DayWindow = { ...DAY_WINDOW, dayStartsAt: `${forDate}T00:00:00.000Z` }
    const onDay = events.filter((e) => dateKey(e.startsAt) === forDate)
    const positioned = new Map(layoutDayEvents(onDay, grid).map((p) => [p.id, p]))
    return onDay
      .filter((e) => positioned.has(e.id))
      .map((e) => {
        const p = positioned.get(e.id)!
        return {
          id: e.id,
          title: e.title,
          kind: e.kind,
          timeLabel: formatEventTime(e.startsAt),
          courseCode: codeByCourse.get(e.courseId) ?? '',
          href:
            e.unitId && e.lessonId
              ? lessonHref(e.courseId, e.unitId, e.lessonId)
              : courseHref(e.courseId),
          topPx: p.topPx,
          heightPx: p.heightPx,
          column: p.column,
          columnCount: p.columnCount,
        }
      })
      .sort((a, b) => a.topPx - b.topPx || a.column - b.column)
  }

  const monday = mondayOf(dateIso)
  const weekDays: PlannerWeekDay[] = Array.from({ length: SCHOOL_DAYS }, (_, i) => {
    const d = new Date(monday.getTime() + i * DAY_MS)
    const iso = d.toISOString().slice(0, 10)
    return {
      dateIso: iso,
      dayLabel: d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
      dayOfMonth: d.getUTCDate(),
      events: toPlannerEvents(filtered, iso),
    }
  })

  const hourCount = DAY_WINDOW.endHour - DAY_WINDOW.startHour + 1
  const hours = Array.from({ length: hourCount }, (_, i) => {
    const hour = DAY_WINDOW.startHour + i
    return { hour, label: hourLabel(hour), topPx: i * DAY_WINDOW.hourPx }
  })

  const weekEnd = new Date(monday.getTime() + (SCHOOL_DAYS - 1) * DAY_MS)
  const dayWindow: DayWindow = { ...DAY_WINDOW, dayStartsAt: `${dateIso}T00:00:00.000Z` }

  return {
    view,
    dateIso,
    dayHeading: dayHeadingFor(dateIso),
    week: {
      start: dayHeadingFor(monday.toISOString().slice(0, 10)),
      end: dayHeadingFor(weekEnd.toISOString().slice(0, 10)),
    },
    hours,
    dayEvents: toPlannerEvents(filtered, dateIso),
    weekDays,
    nowLine: deriveNowLine(now, dayWindow),
    // Reads `mine`, not `filtered`: a calendar dot answers "is anything
    // scheduled on this day", not "does anything survive the currently
    // selected kind chip" — those are different questions, and answering
    // the second one here would make a day with events look empty the
    // moment a filter hides all of them.
    eventDates: [...new Set(mine.map((e) => dateKey(e.startsAt)))].sort(),
    gridHeightPx: hourCount * DAY_WINDOW.hourPx,
  }
}
