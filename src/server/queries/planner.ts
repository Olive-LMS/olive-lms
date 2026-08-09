import { calendarEvents } from '@/fixtures/activity'
import { courses } from '@/fixtures/catalog'
import type { CalendarEvent, CalendarEventKind } from '@/fixtures/types'
import { formatEventTime } from '@/lib/format'
import { courseHref, lessonHref } from '@/lib/routes'
import { deriveNowLine, layoutDayEvents, type DayWindow } from '@/server/derive/day-layout'
import { enrolledCourseIds } from './enrollment'

const DAY_MS = 86_400_000

/** The grid the design draws: 8am through 6pm inclusive, 80px an hour. */
export const DAY_WINDOW = { startHour: 8, endHour: 18, hourPx: 80, gapPx: 10 } as const

const KIND_LABEL: Record<CalendarEventKind, string> = {
  lecture: 'Lecture',
  lab: 'Lab',
  exam: 'Exam',
  'assignment-due': 'Assignment',
}

/** The kinds the planner's single-select chip can filter to. Anything else falls back to `all`. */
const FILTERABLE: readonly string[] = ['lecture', 'lab', 'exam']
const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const

export type PlannerEvent = {
  id: string
  title: string
  kind: CalendarEventKind
  kindLabel: string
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
  weekHeading: string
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
 * and it is validated before it ever reaches `layoutDayEvents` or
 * `deriveNowLine`. Both refuse to compute against a window whose arithmetic
 * doesn't resolve, returning `[]` and `null` respectively rather than a
 * result built from unusable dates; left unchecked, a malformed `date`
 * would silently produce a day that looks genuinely free instead of one
 * that failed to parse. Validating here, once, is what keeps that failure
 * from ever reaching them.
 */
export async function getPlanner(
  userId: string,
  now: string,
  options: { view?: string; date?: string; kind?: string },
): Promise<PlannerView> {
  const view = options.view === 'week' ? 'week' : 'day'
  const kind = options.kind && FILTERABLE.includes(options.kind) ? options.kind : 'all'

  const requestedDate =
    options.date && !Number.isNaN(Date.parse(`${options.date}T00:00:00.000Z`))
      ? options.date
      : dateKey(now)
  const dateIso = requestedDate.slice(0, 10)

  const enrolled = enrolledCourseIds(userId)
  const codeByCourse = new Map(courses.map((c) => [c.id, c.code]))
  const mine = calendarEvents.filter((e) => enrolled.has(e.courseId))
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
          kindLabel: KIND_LABEL[e.kind],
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
  const weekDays: PlannerWeekDay[] = WEEKDAY_LABELS.map((dayLabel, i) => {
    const d = new Date(monday.getTime() + i * DAY_MS)
    const iso = d.toISOString().slice(0, 10)
    return {
      dateIso: iso,
      dayLabel,
      dayOfMonth: d.getUTCDate(),
      events: toPlannerEvents(filtered, iso),
    }
  })

  const hourCount = DAY_WINDOW.endHour - DAY_WINDOW.startHour + 1
  const hours = Array.from({ length: hourCount }, (_, i) => {
    const hour = DAY_WINDOW.startHour + i
    return { hour, label: hourLabel(hour), topPx: i * DAY_WINDOW.hourPx }
  })

  const weekEnd = new Date(monday.getTime() + 4 * DAY_MS)
  const dayWindow: DayWindow = { ...DAY_WINDOW, dayStartsAt: `${dateIso}T00:00:00.000Z` }

  return {
    view,
    dateIso,
    dayHeading: dayHeadingFor(dateIso),
    weekHeading: `Week of ${dayHeadingFor(monday.toISOString().slice(0, 10))} – ${dayHeadingFor(
      weekEnd.toISOString().slice(0, 10),
    )}`,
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
