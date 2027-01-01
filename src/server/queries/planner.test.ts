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
import { calendarEvents } from '@/db/schema'
import { getDb, loadDemoDatabase } from '@/test/db'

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
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', {})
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
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', {})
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
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', { date: '2026-05-25' })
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
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', {})
    const lecture = view.dayEvents.find((e) => e.id === 'cal_psy101_6_1')!
    expect(lecture.title).toBe('Foundations of Early Intervention')
    expect(lecture.kind).toBe('lecture')
    expect(lecture.startsAt).toBe('2026-05-20T09:00:00.000Z')
    expect(lecture.courseCode).toBe('PSY101')
    expect(lecture.href).toBe('/courses/crs_psy101/units/unit_psy101_6/lessons/lsn_psy101_6_1')
    expect(lecture.topPx).toBe(85)
    expect(lecture.heightPx).toBe(150)

    const extra = view.dayEvents.find((e) => e.id === 'cal_psy101_6_extra')!
    expect(extra.kind).toBe('lecture')
    expect(extra.startsAt).toBe('2026-05-20T13:00:00.000Z')
    expect(extra.href).toBe('/courses/crs_psy101')
  })

  it('draws the now-line on today at the right offset, and not on another day', async () => {
    const today = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', {})
    // REFERENCE_NOW is 10:00 UTC, two hours into an 08:00-opening grid at
    // 80px/hour — checking the exact offset, not merely that a line was
    // drawn somewhere, is what tells a correctly-wired `now`/window pair
    // apart from one that happens to produce a non-null result for the
    // wrong reason (the requested view date threaded into the window
    // incorrectly, for instance).
    expect(today.nowLine).toEqual({ topPx: 160, at: REFERENCE_NOW })
    const tomorrow = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', { date: '2026-05-21' })
    expect(tomorrow.nowLine).toBeNull()
  })

  it('filters to a single kind', async () => {
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', { kind: 'lab' })
    expect(view.dayEvents.map((e) => e.id)).toEqual(['cal_psy101_6_2'])
  })

  it('falls back to every kind when the filter is not one it knows', async () => {
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', { kind: 'nonsense' })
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
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', { date: 'not-a-date' })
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
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', { date: '2026-02-30' })
    expect(view.dateIso).toBe('2026-05-20')
  })

  it('falls back to today when the date is missing its day', async () => {
    // `Date.parse` fills in the missing day rather than rejecting the
    // omission: '2026-05' parses to 2026-05-01, not NaN.
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', { date: '2026-05' })
    expect(view.dateIso).toBe('2026-05-20')
  })

  it('falls back to today when the date is a bare year', async () => {
    // Same shape of gap, one field shorter: '2026' parses to 2026-01-01.
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', { date: '2026' })
    expect(view.dateIso).toBe('2026-05-20')
  })

  it('accepts a genuine leap day rather than rejecting it as malformed', async () => {
    // The fix for the three cases above has to reject a string whose
    // round-tripped date differs from itself — not merely a string with an
    // unusual shape. 2028 is a leap year, so 2028-02-29 is a real day, and a
    // guard that rejected it too would be worse than the one it replaces.
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', { date: '2028-02-29' })
    expect(view.dateIso).toBe('2028-02-29')
  })

  it('splits the colliding pair into two columns and leaves the rest at one', async () => {
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', {})
    const lab = view.dayEvents.find((e) => e.id === 'cal_psy101_6_2')!
    const overlapping = view.dayEvents.find((e) => e.id === 'cal_psy101_6_extra')!
    const solo = view.dayEvents.find((e) => e.id === 'cal_psy101_6_1')!
    expect(lab.columnCount).toBe(2)
    expect(overlapping.columnCount).toBe(2)
    expect(lab.column).not.toBe(overlapping.column)
    expect(solo.columnCount).toBe(1)
  })

  it('builds a Monday-to-Friday week with each day on its own date and its own events', async () => {
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', { view: 'week' })
    expect(view.weekDays.map((d) => d.startsAt)).toEqual(
      view.weekDays.map((d) => `${d.dateIso}T00:00:00.000Z`),
    )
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
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', {})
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
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', {
      date: '2026-05-21',
      kind: 'lab',
    })
    expect(view.dayEvents).toEqual([])
    expect(view.eventDates).toEqual(['2026-05-20', '2026-05-21', '2026-05-22', '2026-05-25'])
  })

  it('shows nothing to someone enrolled in nothing', async () => {
    const view = await getPlanner('usr_nobody', REFERENCE_NOW, 'UTC', {})
    expect(view.dayEvents).toEqual([])
    expect(view.eventDates).toEqual([])
  })

  it('has a line for every hour of the grid', async () => {
    const view = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', {})
    expect(view.hours).toHaveLength(11)
    expect(view.hours[0]!.at).toBe('2026-05-20T08:00:00.000Z')
    expect(view.hours.at(-1)!.at).toBe('2026-05-20T18:00:00.000Z')
    expect(view.hours.map((h) => h.topPx)).toEqual([
      0, 80, 160, 240, 320, 400, 480, 560, 640, 720, 800,
    ])
    expect(view.gridHeightPx).toBe(880)
  })

  it('heads the screen with the day and the week being viewed', async () => {
    const day = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', {})
    expect(day.startsAt).toBe('2026-05-20T00:00:00.000Z')
    const week = await getPlanner('usr_donna', REFERENCE_NOW, 'UTC', { view: 'week' })
    expect(week.week).toEqual({
      start: '2026-05-18T00:00:00.000Z',
      end: '2026-05-22T00:00:00.000Z',
    })
  })
})

// These add to the database, so they come last.
describe('getPlanner in the institution’s zone', () => {
  beforeAll(async () => {
    const [any] = await getDb().select().from(calendarEvents).limit(1)
    const event = (startsAt: string, endsAt: string) => ({
      orgId: any!.orgId,
      courseId: 'crs_psy101',
      kind: 'lab' as const,
      title: 'Lab',
      startsAt,
      endsAt,
    })
    await getDb()
      .insert(calendarEvents)
      .values([
        // Nine to ten in the morning in New York, on the days its clocks change.
        event('2026-03-08T13:00:00.000Z', '2026-03-08T14:00:00.000Z'),
        event('2026-11-01T14:00:00.000Z', '2026-11-01T15:00:00.000Z'),
        // A quarter past nine on New Year’s Day in Kathmandu, and still the old year in Los Angeles.
        event('2027-01-01T03:30:00.000Z', '2027-01-01T05:00:00.000Z'),
      ])
  })

  const planner = (now: string, zone: string, options = {}) =>
    getPlanner('usr_donna', now, zone, options)

  it('opens on the day it is there', async () => {
    const now = '2026-12-31T18:15:00.000Z'
    expect((await planner(now, 'Asia/Kathmandu')).dateIso).toBe('2027-01-01')
    expect((await planner(now, 'America/St_Johns')).dateIso).toBe('2026-12-31')
  })

  it('dates the hours and the headings from the day there', async () => {
    const view = await planner(REFERENCE_NOW, 'Asia/Kathmandu', { date: '2027-01-01' })
    expect(view.startsAt).toBe('2026-12-31T18:15:00.000Z')
    expect(view.hours[0]!.at).toBe('2027-01-01T02:15:00.000Z')
    expect(view.week).toEqual({
      start: '2026-12-27T18:15:00.000Z',
      end: '2026-12-31T18:15:00.000Z',
    })
    expect(view.weekDays[4]).toMatchObject({
      dateIso: '2027-01-01',
      startsAt: '2026-12-31T18:15:00.000Z',
    })
  })

  it('puts an event on the day and at the height it happens there', async () => {
    const date = '2027-01-01'
    const here = await planner(REFERENCE_NOW, 'Asia/Kathmandu', { date })
    // 09:15 is an hour and a quarter into the grid, and half a gap below that.
    expect(here.dayEvents).toMatchObject([{ topPx: 105, startsAt: '2027-01-01T03:30:00.000Z' }])
    expect(here.eventDates).toContain(date)

    const behind = await planner(REFERENCE_NOW, 'America/Los_Angeles', { date: '2026-12-31' })
    expect(behind.eventDates).toContain('2026-12-31')
    expect(behind.eventDates).not.toContain(date)
    // 7:30 in the evening, after the grid closes.
    expect(behind.dayEvents).toEqual([])
  })

  it.each([
    ['forward', '2026-03-08', '2026-03-08T14:30:00.000Z'],
    ['back', '2026-11-01', '2026-11-01T15:30:00.000Z'],
  ])('keeps nine in the morning in its place when the clocks go %s', async (_, date, now) => {
    const view = await planner(now, 'America/New_York')
    expect(view.dateIso).toBe(date)
    expect(view.dayEvents.map((e) => [e.topPx, e.heightPx])).toEqual([[85, 70]])
    expect(view.nowLine).toEqual({ topPx: 200, at: now })
  })

  it('draws the week around the day it is there', async () => {
    // Sunday evening in UTC, and Monday in Kathmandu.
    const now = '2026-05-24T18:20:00.000Z'
    const mondays = async (zone: string) =>
      (await planner(now, zone, { view: 'week' })).weekDays[0]!.dateIso
    expect(await mondays('Asia/Kathmandu')).toBe('2026-05-25')
    expect(await mondays('UTC')).toBe('2026-05-18')
  })
})
