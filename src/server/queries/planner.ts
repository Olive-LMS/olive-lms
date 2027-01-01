import { asc, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { calendarEvents } from '@/db/schema'
import type { CalendarEvent, CalendarEventKind } from '@/fixtures/types'
import { courseHref, lessonHref } from '@/lib/routes'
import { addDays, dayOf, hourOf, mondayOf, startOf } from '@/lib/zoned-time'
import { deriveNowLine, layoutDayEvents, type DayWindow } from '@/server/derive/day-layout'
import { enrolledCourses } from './enrollment'

const HOUR_MS = 3_600_000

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
  startsAt: string
  courseCode: string
  href: string
  topPx: number
  heightPx: number
  column: number
  columnCount: number
}

export type PlannerWeekDay = {
  dateIso: string
  /** The moment the day begins, to write it out from. */
  startsAt: string
  events: PlannerEvent[]
}

export type PlannerView = {
  view: 'day' | 'week'
  dateIso: string
  /** The moment the day being viewed begins. */
  startsAt: string
  /** When the first and the last day of the week view begin. */
  week: { start: string; end: string }
  hours: { at: string; topPx: number }[]
  dayEvents: PlannerEvent[]
  weekDays: PlannerWeekDay[]
  /** The height of `now`, when it is on the grid. */
  nowLine: { at: string; topPx: number } | null
  /** Bare dates holding at least one event, for the calendar's dots. */
  eventDates: string[]
  gridHeightPx: number
}

/**
 * Whether `date` names a real calendar day, in full. `Date.parse` alone would
 * not say: it reads `'2026-02-30'` as 2 March and `'2026-05'` as the first, so
 * the grid would be built for another day than the one the address names.
 */
const isCalendarDate = (date: string): boolean => z.iso.date().safeParse(date).success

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
  timeZone: string,
  options: { view?: string; date?: string; kind?: string },
): Promise<PlannerView> {
  const view = options.view === 'week' ? 'week' : 'day'
  const kind = normalizePlannerKind(options.kind)

  const dateIso = options.date && isCalendarDate(options.date) ? options.date : dayOf(now, timeZone)
  const windowOn = (day: string): DayWindow => ({
    ...DAY_WINDOW,
    opensAt: hourOf(day, DAY_WINDOW.startHour, timeZone),
  })

  const codeByCourse = new Map((await enrolledCourses(userId)).map((c) => [c.id, c.code]))
  const mine = await getDb()
    .select()
    .from(calendarEvents)
    .where(inArray(calendarEvents.courseId, [...codeByCourse.keys()]))
    .orderBy(asc(calendarEvents.startsAt), asc(calendarEvents.id))
  const dayOfEvent = new Map(mine.map((e) => [e.id, dayOf(e.startsAt, timeZone)]))
  const filtered = kind === 'all' ? mine : mine.filter((e) => e.kind === kind)

  const toPlannerEvents = (events: readonly CalendarEvent[], forDate: string): PlannerEvent[] => {
    const onDay = events.filter((e) => dayOfEvent.get(e.id) === forDate)
    const positioned = new Map(layoutDayEvents(onDay, windowOn(forDate)).map((p) => [p.id, p]))
    return onDay
      .filter((e) => positioned.has(e.id))
      .map((e) => {
        const p = positioned.get(e.id)!
        return {
          id: e.id,
          title: e.title,
          kind: e.kind,
          startsAt: e.startsAt,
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
    const iso = addDays(monday, i)
    return {
      dateIso: iso,
      startsAt: startOf(iso, timeZone),
      events: toPlannerEvents(filtered, iso),
    }
  })

  const hourCount = DAY_WINDOW.endHour - DAY_WINDOW.startHour + 1
  const grid = windowOn(dateIso)
  const hours = Array.from({ length: hourCount }, (_, i) => ({
    at: new Date(Date.parse(grid.opensAt) + i * HOUR_MS).toISOString(),
    topPx: i * DAY_WINDOW.hourPx,
  }))

  return {
    view,
    dateIso,
    startsAt: startOf(dateIso, timeZone),
    week: {
      start: startOf(monday, timeZone),
      end: startOf(addDays(monday, SCHOOL_DAYS - 1), timeZone),
    },
    hours,
    dayEvents: toPlannerEvents(filtered, dateIso),
    weekDays,
    nowLine: deriveNowLine(now, grid),
    // Reads `mine`, not `filtered`: a calendar dot answers "is anything
    // scheduled on this day", not "does anything survive the currently
    // selected kind chip" — those are different questions, and answering
    // the second one here would make a day with events look empty the
    // moment a filter hides all of them.
    eventDates: [...new Set(dayOfEvent.values())].sort(),
    gridHeightPx: hourCount * DAY_WINDOW.hourPx,
  }
}
