import { beforeAll, describe, expect, it, vi } from 'vitest'
import { REFERENCE_NOW } from '@/fixtures/now'
import type { CalendarEvent } from '@/fixtures/types'

// Every real event on 2026-05-20 happens to already be authored in the
// fixture file in start-time order (6_1, 6_2, 6_extra, 6_3), so no call
// against that day alone can tell a genuinely sorted `dayEvents` apart from
// one that merely preserves `calendarEvents`' own array order — the risk
// `activity.ts`'s own fixture comment calls out directly. These three, on a
// date nothing else in the fixture set touches, are authored middle, latest,
// earliest, so only a real sort by start time produces ascending output.
const OUT_OF_ORDER_EVENTS = vi.hoisted((): CalendarEvent[] => [
  {
    id: 'cal_orderprobe_mid',
    courseId: 'crs_psy101',
    unitId: null,
    lessonId: null,
    kind: 'lecture',
    title: 'mid',
    startsAt: '2026-05-25T12:00:00.000Z',
    endsAt: '2026-05-25T13:00:00.000Z',
  },
  {
    id: 'cal_orderprobe_late',
    courseId: 'crs_psy101',
    unitId: null,
    lessonId: null,
    kind: 'lecture',
    title: 'late',
    startsAt: '2026-05-25T15:00:00.000Z',
    endsAt: '2026-05-25T16:00:00.000Z',
  },
  {
    id: 'cal_orderprobe_early',
    courseId: 'crs_psy101',
    unitId: null,
    lessonId: null,
    kind: 'lecture',
    title: 'early',
    startsAt: '2026-05-25T09:00:00.000Z',
    endsAt: '2026-05-25T10:00:00.000Z',
  },
])

vi.mock('@/fixtures/activity', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/fixtures/activity')>()
  return { ...actual, calendarEvents: [...actual.calendarEvents, ...OUT_OF_ORDER_EVENTS] }
})

import { getPlanner, normalizePlannerKind } from './planner'
import { loadDemoDatabase } from '@/test/db'

vi.mock('@/db/client', () => import('@/test/db'))
beforeAll(loadDemoDatabase)

describe('normalizePlannerKind', () => {
  it('passes a filterable kind through unchanged', () => {
    expect(normalizePlannerKind('lab')).toBe('lab')
  })

  it('falls back to all for an unrecognised kind, the same way getPlanner itself does', () => {
    expect(normalizePlannerKind('nonsense')).toBe('all')
  })

  it('falls back to all when no kind is given at all', () => {
    expect(normalizePlannerKind(undefined)).toBe('all')
  })
})

describe('getPlanner', () => {
  it('defaults to the day the clock falls in', async () => {
    const view = await getPlanner('usr_donna', REFERENCE_NOW, {})
    expect(view.dateIso).toBe('2026-05-20')
    expect(view.view).toBe('day')
  })

  it('shows only that day’s events, in start-time order', async () => {
    // Four rows in the fixture fall on 2026-05-20 — 6_1, the 12:30 lab
    // (6_2), the 13:00 lecture that overlaps it (6_extra), and 6_3 — and
    // this asserts the full set, in the order their start times put them
    // in, not merely a count: an implementation that happened to return
    // them in fixture-authoring order would agree with a length check but
    // not with this.
    const view = await getPlanner('usr_donna', REFERENCE_NOW, {})
    expect(view.dayEvents.map((e) => e.id)).toEqual([
      'cal_psy101_6_1',
      'cal_psy101_6_2',
      'cal_psy101_6_extra',
      'cal_psy101_6_3',
    ])
  })

  it('sorts by start time even when the source data is not, unlike the case above', async () => {
    // The day above can't prove the sort is doing anything: its four events
    // are already start-time-ascending in `calendarEvents`' own authoring
    // order, so a version of `getPlanner` that never sorted `dayEvents` at
    // all would still pass that assertion. `cal_orderprobe_*` (mocked in
    // above via `importOriginal`, the technique `enrollment.test.ts` and
    // `notifications.test.ts` already established) is authored middle,
    // latest, earliest on a date nothing else touches, so only a real sort
    // produces earliest-to-latest output here.
    const view = await getPlanner('usr_donna', REFERENCE_NOW, { date: '2026-05-25' })
    expect(view.dayEvents.map((e) => e.id)).toEqual([
      'cal_orderprobe_early',
      'cal_orderprobe_mid',
      'cal_orderprobe_late',
    ])
  })

  it('maps every field a row needs, not only its id', async () => {
    // One event with a lesson (the lessonHref branch) and one without (the
    // courseHref fallback — cal_psy101_6_extra has no lessonId, being a
    // supplementary session rather than a tracked lesson page) — so both
    // branches of the href decision are exercised, not just whichever one a
    // single sample event happens to hit.
    const view = await getPlanner('usr_donna', REFERENCE_NOW, {})
    const lecture = view.dayEvents.find((e) => e.id === 'cal_psy101_6_1')!
    expect(lecture.title).toBe('Foundations of Early Intervention')
    expect(lecture.kind).toBe('lecture')
    expect(lecture.kindLabel).toBe('Lecture')
    expect(lecture.timeLabel).toBe('9am, 20 May')
    expect(lecture.courseCode).toBe('PSY101')
    expect(lecture.href).toBe('/courses/crs_psy101/units/unit_psy101_6/lessons/lsn_psy101_6_1')
    expect(lecture.topPx).toBe(85)
    expect(lecture.heightPx).toBe(150)

    const extra = view.dayEvents.find((e) => e.id === 'cal_psy101_6_extra')!
    expect(extra.kindLabel).toBe('Lecture')
    expect(extra.timeLabel).toBe('1pm, 20 May')
    expect(extra.href).toBe('/courses/crs_psy101')
  })

  it('draws the now-line on today at the right offset, and not on another day', async () => {
    const today = await getPlanner('usr_donna', REFERENCE_NOW, {})
    // REFERENCE_NOW is 10:00 UTC, two hours into an 08:00-opening grid at
    // 80px/hour — checking the exact offset, not merely that a line was
    // drawn somewhere, is what tells a correctly-wired `now`/window pair
    // apart from one that happens to produce a non-null result for the
    // wrong reason (the requested view date threaded into the window
    // incorrectly, for instance).
    expect(today.nowLine).toEqual({ topPx: 160, timeLabel: '10:00' })
    const tomorrow = await getPlanner('usr_donna', REFERENCE_NOW, { date: '2026-05-21' })
    expect(tomorrow.nowLine).toBeNull()
  })

  it('filters to a single kind', async () => {
    const view = await getPlanner('usr_donna', REFERENCE_NOW, { kind: 'lab' })
    expect(view.dayEvents.map((e) => e.id)).toEqual(['cal_psy101_6_2'])
  })

  it('falls back to every kind when the filter is not one it knows', async () => {
    const view = await getPlanner('usr_donna', REFERENCE_NOW, { kind: 'nonsense' })
    expect(view.dayEvents.map((e) => e.id)).toEqual([
      'cal_psy101_6_1',
      'cal_psy101_6_2',
      'cal_psy101_6_extra',
      'cal_psy101_6_3',
    ])
  })

  it('falls back to today when the date will not parse, and the grid still works', async () => {
    // Checking only `dateIso` would pass for an implementation that fixes
    // the label but still threads the unparsed `options.date` into the
    // window `layoutDayEvents`/`deriveNowLine` compute against — both
    // functions return nothing rather than throw on a window whose
    // arithmetic doesn't resolve, so a day that looks genuinely free is
    // indistinguishable from a broken one unless something also checks
    // that the grid is still populated after the fallback.
    const view = await getPlanner('usr_donna', REFERENCE_NOW, { date: 'not-a-date' })
    expect(view.dateIso).toBe('2026-05-20')
    expect(view.dayEvents.length).toBe(4)
    expect(view.nowLine).not.toBeNull()
  })

  it('falls back to today when the date names a day that does not exist', async () => {
    // `Date.parse` never throws on this — it rolls '2026-02-30' forward to
    // 2026-03-02, a real day that just isn't the one the string names. A
    // NaN-only guard would accept it verbatim and build the whole grid,
    // heading, and every link for 2 March while `dateIso` still read
    // '2026-02-30' — a value that names one day while the screen shows
    // another, worse than a rejected input because nothing about the
    // result looks wrong.
    const view = await getPlanner('usr_donna', REFERENCE_NOW, { date: '2026-02-30' })
    expect(view.dateIso).toBe('2026-05-20')
  })

  it('falls back to today when the date is missing its day', async () => {
    // `Date.parse` fills in the missing day rather than rejecting the
    // omission: '2026-05' parses to 2026-05-01, not NaN.
    const view = await getPlanner('usr_donna', REFERENCE_NOW, { date: '2026-05' })
    expect(view.dateIso).toBe('2026-05-20')
  })

  it('falls back to today when the date is a bare year', async () => {
    // Same shape of gap, one field shorter: '2026' parses to 2026-01-01.
    const view = await getPlanner('usr_donna', REFERENCE_NOW, { date: '2026' })
    expect(view.dateIso).toBe('2026-05-20')
  })

  it('accepts a genuine leap day rather than rejecting it as malformed', async () => {
    // The fix for the three cases above has to reject a string whose
    // round-tripped date differs from itself — not merely a string with an
    // unusual shape. 2028 is a leap year, so 2028-02-29 is a real day, and a
    // guard that rejected it too would be worse than the one it replaces.
    const view = await getPlanner('usr_donna', REFERENCE_NOW, { date: '2028-02-29' })
    expect(view.dateIso).toBe('2028-02-29')
  })

  it('splits the colliding pair into two columns and leaves the rest at one', async () => {
    const view = await getPlanner('usr_donna', REFERENCE_NOW, {})
    const lab = view.dayEvents.find((e) => e.id === 'cal_psy101_6_2')!
    const overlapping = view.dayEvents.find((e) => e.id === 'cal_psy101_6_extra')!
    const solo = view.dayEvents.find((e) => e.id === 'cal_psy101_6_1')!
    expect(lab.columnCount).toBe(2)
    expect(overlapping.columnCount).toBe(2)
    expect(lab.column).not.toBe(overlapping.column)
    expect(solo.columnCount).toBe(1)
  })

  it('builds a Monday-to-Friday week with each day on its own date and its own events', async () => {
    const view = await getPlanner('usr_donna', REFERENCE_NOW, { view: 'week' })
    expect(view.weekDays.map((d) => d.dayLabel)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
    // The full, ordered date sequence — not one date looked up by `.find` —
    // so an implementation that returned the same day five times, or that
    // shifted which weekday a date lands on, fails here instead of merely
    // failing to be found by a later lookup.
    expect(view.weekDays.map((d) => d.dateIso)).toEqual([
      '2026-05-18',
      '2026-05-19',
      '2026-05-20',
      '2026-05-21',
      '2026-05-22',
    ])
    expect(view.weekDays.map((d) => d.dayOfMonth)).toEqual([18, 19, 20, 21, 22])
    expect(view.weekDays.find((d) => d.dateIso === '2026-05-20')!.events.length).toBe(4)
    expect(view.weekDays.find((d) => d.dateIso === '2026-05-18')!.events).toEqual([])
    // Two different non-empty days, each with its own distinct event —
    // proves events land in the weekday bucket that actually matches their
    // own date rather than all piling onto one day or bleeding across days.
    expect(view.weekDays.find((d) => d.dateIso === '2026-05-21')!.events.map((e) => e.id)).toEqual([
      'cal_psy101_7_1',
    ])
    expect(view.weekDays.find((d) => d.dateIso === '2026-05-22')!.events.map((e) => e.id)).toEqual([
      'cal_psy101_7_3',
    ])
  })

  it('reports every date holding an event, for the calendar’s dots', async () => {
    const view = await getPlanner('usr_donna', REFERENCE_NOW, {})
    // Includes 2026-05-25 alongside the three real dates: the mocked
    // out-of-order events above land there too, and enrolledCourses
    // already carries `crs_psy101`.
    expect(view.eventDates).toEqual(['2026-05-20', '2026-05-21', '2026-05-22', '2026-05-25'])
  })

  it('dots a day when anything is scheduled on it, even under a kind filter that hides that day’s own row', async () => {
    // A calendar dot answers "is anything scheduled here", not "does
    // anything survive the currently-selected chip" — so `eventDates` has
    // to read every enrolled event before the kind filter narrows them.
    // 2026-05-21 holds one row, a lecture (cal_psy101_7_1); filtering to
    // 'lab' empties that day's own `dayEvents` while its dot in
    // `eventDates` has to survive regardless. A test that only ever calls
    // with the default `all` kind cannot tell an unfiltered `eventDates`
    // apart from one filtered before the dots are read — both produce the
    // same dates when nothing is being filtered out.
    const view = await getPlanner('usr_donna', REFERENCE_NOW, {
      date: '2026-05-21',
      kind: 'lab',
    })
    expect(view.dayEvents).toEqual([])
    expect(view.eventDates).toEqual(['2026-05-20', '2026-05-21', '2026-05-22', '2026-05-25'])
  })

  it('shows nothing to someone enrolled in nothing', async () => {
    const view = await getPlanner('usr_nobody', REFERENCE_NOW, {})
    expect(view.dayEvents).toEqual([])
    expect(view.eventDates).toEqual([])
  })

  it('labels the hour gutter across the whole grid', async () => {
    const view = await getPlanner('usr_donna', REFERENCE_NOW, {})
    expect(view.hours.map((h) => h.label)).toEqual([
      '08am',
      '09am',
      '10am',
      '11am',
      '12pm',
      '01pm',
      '02pm',
      '03pm',
      '04pm',
      '05pm',
      '06pm',
    ])
    expect(view.hours.map((h) => h.topPx)).toEqual([
      0, 80, 160, 240, 320, 400, 480, 560, 640, 720, 800,
    ])
    expect(view.gridHeightPx).toBe(880)
  })

  it('headings read the viewed date in UTC, whatever day is on screen', async () => {
    // Both headings come from `Intl.DateTimeFormat` with `timeZone: 'UTC'`
    // rather than a `getUTC*` accessor chain, so `date-safety.test.ts`'s
    // scanner — which only knows the seven local `Date.prototype` accessor
    // names — has nothing to flag here; asserting the actual label is what
    // proves the formatting is correct, since the scanner's silence proves
    // only that it isn't wrong in the one specific way it checks for.
    const day = await getPlanner('usr_donna', REFERENCE_NOW, {})
    expect(day.dayHeading).toBe('Wednesday, 20 May 2026')
    const week = await getPlanner('usr_donna', REFERENCE_NOW, { view: 'week' })
    expect(week.weekHeading).toBe('Week of Monday, 18 May 2026 – Friday, 22 May 2026')
  })
})
