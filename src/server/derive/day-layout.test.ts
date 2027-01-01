import { describe, expect, it } from 'vitest'
import { calendarEvents } from '@/fixtures/activity'
import type { CalendarEvent } from '@/fixtures/types'
import { deriveNowLine, layoutDayEvents, type DayWindow } from './day-layout'

const WINDOW: DayWindow = {
  opensAt: '2026-05-20T08:00:00.000Z',
  startHour: 8,
  endHour: 18,
  hourPx: 80,
  gapPx: 10,
}

/** A bare event; only the times and the id matter to layout. */
const at = (id: string, from: string, to: string): CalendarEvent => ({
  id,
  courseId: 'crs_psy101',
  unitId: null,
  lessonId: null,
  kind: 'lecture',
  title: id,
  startsAt: `2026-05-20T${from}:00.000Z`,
  endsAt: `2026-05-20T${to}:00.000Z`,
})

const byId = (laid: ReturnType<typeof layoutDayEvents>, id: string) =>
  laid.find((e) => e.id === id)!

describe('layoutDayEvents', () => {
  it('places an event at its offset from the top of the grid', () => {
    const [e] = layoutDayEvents([at('a', '09:00', '11:00')], WINDOW)
    // 09:00 is one hour into an 08:00 grid, plus half the gap.
    expect(e!.topPx).toBe(85)
    // Two hours tall, less the gap.
    expect(e!.heightPx).toBe(150)
  })

  it('gives events that do not overlap the full width', () => {
    const laid = layoutDayEvents([at('a', '09:00', '10:00'), at('b', '11:00', '12:00')], WINDOW)
    expect(laid.map((e) => e.columnCount)).toEqual([1, 1])
    expect(laid.map((e) => e.column)).toEqual([0, 0])
  })

  it('splits two overlapping events into adjacent columns', () => {
    const laid = layoutDayEvents([at('a', '12:30', '13:30'), at('b', '13:00', '14:30')], WINDOW)
    expect(byId(laid, 'a').column).toBe(0)
    expect(byId(laid, 'b').column).toBe(1)
    expect(laid.every((e) => e.columnCount === 2)).toBe(true)
  })

  it("keeps a long event's group open through a short middle one, so a later overlap is not split off", () => {
    // b ends (10:00) well before a does (12:00). Grouping that compares each
    // event only to the one immediately before it — instead of tracking the
    // group's running-max end — would close the group right after b and give
    // c a group of its own, even though c (10:30-11:00) still sits inside a.
    // b's end has to stop mattering once a's later end is on the table.
    const laid = layoutDayEvents(
      [at('a', '09:00', '12:00'), at('b', '09:30', '10:00'), at('c', '10:30', '11:00')],
      WINDOW,
    )
    expect(byId(laid, 'a').column).toBe(0)
    expect(byId(laid, 'b').column).toBe(1)
    expect(byId(laid, 'c').column).toBe(1)
    expect(laid.every((e) => e.columnCount === 2)).toBe(true)
  })

  it('groups events by their sorted order, not the order they were given in', () => {
    // Fed as a caller reading rows by id might produce them: b (11:00-12:00)
    // arrives right after a, even though c (09:30-11:30) actually starts
    // between them. Skipping the sort would let a's group close as soon as
    // b is seen, before c is ever compared against it — a would wrongly
    // report columnCount 1 and render full width straight through c, which
    // does overlap it.
    const laid = layoutDayEvents(
      [at('a', '09:00', '10:00'), at('b', '11:00', '12:00'), at('c', '09:30', '11:30')],
      WINDOW,
    )
    expect(byId(laid, 'a').column).toBe(0)
    expect(byId(laid, 'c').column).toBe(1)
    expect(byId(laid, 'b').column).toBe(0)
    expect(laid.every((e) => e.columnCount === 2)).toBe(true)
  })

  it('breaks an equal start by placing the longer event first', () => {
    // z and long share a start instant. Sorting the tie the other way puts
    // the shorter event (z) first; z then closes its own group immediately
    // after itself, and long opens a second group alone — both wrongly
    // report columnCount 1 and would render full-width on top of each other,
    // even though they share an instant and cannot both take the full row.
    const laid = layoutDayEvents([at('z', '09:00', '09:00'), at('long', '09:00', '11:00')], WINDOW)
    expect(byId(laid, 'long').column).toBe(0)
    expect(byId(laid, 'z').column).toBe(1)
    expect(laid.every((e) => e.columnCount === 2)).toBe(true)
  })

  it('keeps a touching pair in separate groups, even when a later event chains onto the second', () => {
    // b starts exactly when a ends, so a and b must not become one group —
    // but c genuinely overlaps only b. A touching pair alone can't expose a
    // group boundary that has gone from inclusive (>=) to exclusive (>),
    // because whichever group a ends up in, column reuse still hands b a's
    // freed column and the numbers come out the same either way. Chaining c
    // onto b is what makes the difference visible: if the boundary let the
    // exact touch merge a into b and c's group, a would be swept in too and
    // wrongly report a column count of 2, even though nothing overlaps it.
    const laid = layoutDayEvents(
      [at('a', '09:00', '10:00'), at('b', '10:00', '11:00'), at('c', '10:15', '10:45')],
      WINDOW,
    )
    expect(byId(laid, 'a').column).toBe(0)
    expect(byId(laid, 'a').columnCount).toBe(1)
    expect(byId(laid, 'b').column).toBe(0)
    expect(byId(laid, 'c').column).toBe(1)
    expect(byId(laid, 'b').columnCount).toBe(2)
    expect(byId(laid, 'c').columnCount).toBe(2)
  })

  it('reuses a column the instant its earlier occupant ends, without opening a needless one', () => {
    // x ends exactly when z starts, but x, y, and z are already one group
    // because y bridges them — y overlaps both, so this is about column
    // reuse inside a group, not about the group boundary. If reuse only
    // accepted a strictly earlier end (<= relaxed to <), z would open a
    // third column instead of reclaiming x's, and every event in the group
    // would wrongly report columnCount 3.
    const laid = layoutDayEvents(
      [at('x', '09:00', '10:00'), at('y', '09:30', '11:00'), at('z', '10:00', '10:30')],
      WINDOW,
    )
    expect(byId(laid, 'x').column).toBe(0)
    expect(byId(laid, 'y').column).toBe(1)
    expect(byId(laid, 'z').column).toBe(0)
    expect(laid.every((e) => e.columnCount === 2)).toBe(true)
  })

  it('clamps an event that starts before the grid does', () => {
    const [e] = layoutDayEvents([at('a', '07:00', '09:00')], WINDOW)
    expect(e!.topPx).toBe(5)
    expect(e!.heightPx).toBe(70)
  })

  it('clamps an event that runs past the end of the grid', () => {
    const [e] = layoutDayEvents([at('a', '18:30', '23:00')], WINDOW)
    // The window ends at 19:00, one hour past the last label.
    expect(e!.heightPx).toBe(30)
  })

  it('drops an event that falls entirely outside the grid', () => {
    expect(layoutDayEvents([at('a', '05:00', '07:00')], WINDOW)).toEqual([])
  })

  it("drops an event clamped to a single instant at the window's opening edge", () => {
    // Ends exactly when the grid opens (08:00): a positive-length event
    // clamped down to nothing, not a genuine overlap with the window.
    expect(layoutDayEvents([at('a', '06:00', '08:00')], WINDOW)).toEqual([])
  })

  it("drops an event clamped to a single instant at the window's closing edge", () => {
    // Starts exactly when the grid closes (19:00 — one hour past endHour):
    // the same clamped-to-nothing case at the other boundary.
    expect(layoutDayEvents([at('a', '19:00', '21:00')], WINDOW)).toEqual([])
  })

  it('gives a zero-length event the same minimum height as any event under it', () => {
    const [e] = layoutDayEvents([at('a', '09:00', '09:00')], WINDOW)
    expect(e!.heightPx).toBe(WINDOW.gapPx)
  })

  it('drops an event whose date cannot be parsed, leaving the others laid out normally', () => {
    // Only startsAt is malformed, endsAt parses fine — an `&&` in place of
    // the guard's `||` would let this one slip back through, since it isn't
    // NaN on both sides.
    const malformed: CalendarEvent = {
      id: 'bad',
      courseId: 'crs_psy101',
      unitId: null,
      lessonId: null,
      kind: 'lecture',
      title: 'bad',
      startsAt: 'not-a-date',
      endsAt: '2026-05-20T10:00:00.000Z',
    }
    const laid = layoutDayEvents([at('a', '09:00', '10:00'), malformed], WINDOW)
    expect(laid.map((e) => e.id)).toEqual(['a'])
    expect(byId(laid, 'a').topPx).toBe(85)
    expect(byId(laid, 'a').heightPx).toBe(70)
  })

  it('returns no events at all for a window whose day cannot be parsed, not NaN geometry for every one', () => {
    // Both events here are perfectly well-formed — only the window is
    // malformed. Asserting an empty array is the point: a NaN bound taints
    // every event's clamp, not just a malformed row's, so the correct
    // answer is nothing, the same as `deriveNowLine` returns for this input.
    const brokenWindow = { ...WINDOW, opensAt: 'nonsense' }
    const laid = layoutDayEvents(
      [at('a', '09:00', '10:00'), at('b', '11:00', '12:00')],
      brokenWindow,
    )
    expect(laid).toEqual([])
  })

  it('lays out the fixture day the design shows, splitting the pair that collides', () => {
    const day = calendarEvents.filter((e) => e.startsAt.startsWith('2026-05-20'))
    const laid = layoutDayEvents(day, WINDOW)
    expect(laid.length).toBe(day.length)
    // The 12:30 lab and the 13:00 lecture are the collision.
    expect(byId(laid, 'cal_psy101_6_2').columnCount).toBe(2)
    // The 09:00 lecture is alone in its group and keeps the full width.
    expect(byId(laid, 'cal_psy101_6_1').columnCount).toBe(1)
  })
})

describe('deriveNowLine', () => {
  it('places the marker at the current time within the day being viewed', () => {
    const now = '2026-05-20T12:30:00.000Z'
    const line = deriveNowLine(now, WINDOW)
    // 12:30 is four and a half hours into an 08:00 grid.
    expect(line).toEqual({ topPx: 360, at: now })
  })

  it('has no marker on a day that is not today', () => {
    const tomorrow = { ...WINDOW, opensAt: '2026-05-21T08:00:00.000Z' }
    expect(deriveNowLine('2026-05-20T12:30:00.000Z', tomorrow)).toBeNull()
  })

  it('has no marker before the grid opens', () => {
    expect(deriveNowLine('2026-05-20T06:00:00.000Z', WINDOW)).toBeNull()
  })

  it('has no marker after the grid closes', () => {
    expect(deriveNowLine('2026-05-20T20:00:00.000Z', WINDOW)).toBeNull()
  })

  it('counts from the moment the grid opens, wherever that is', () => {
    // Eight in the morning in Kathmandu, and five past nine.
    const window = { ...WINDOW, opensAt: '2026-05-20T02:15:00.000Z' }
    expect(deriveNowLine('2026-05-20T03:20:00.000Z', window)?.topPx).toBe((65 / 60) * 80)
  })

  it('has no marker when now cannot be parsed', () => {
    expect(deriveNowLine('not-a-date', WINDOW)).toBeNull()
  })

  it("has no marker when the window's day cannot be parsed", () => {
    const brokenDay = { ...WINDOW, opensAt: 'nonsense' }
    expect(deriveNowLine('2026-05-20T12:30:00.000Z', brokenDay)).toBeNull()
  })

  it('includes the marker at the instant the grid opens', () => {
    expect(deriveNowLine('2026-05-20T08:00:00.000Z', WINDOW)).toEqual({
      topPx: 0,
      at: '2026-05-20T08:00:00.000Z',
    })
  })

  it('includes the marker at the instant the grid closes', () => {
    expect(deriveNowLine('2026-05-20T19:00:00.000Z', WINDOW)).toEqual({
      topPx: 880,
      at: '2026-05-20T19:00:00.000Z',
    })
  })
})
