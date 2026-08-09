import { describe, expect, it } from 'vitest'
import { calendarEvents } from '@/fixtures/activity'
import type { CalendarEvent } from '@/fixtures/types'
import { layoutDayEvents, type DayWindow } from './day-layout'

const WINDOW: DayWindow = {
  dayStartsAt: '2026-05-20T00:00:00.000Z',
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

const byId = (laid: ReturnType<typeof layoutDayEvents>, id: string) => laid.find((e) => e.id === id)!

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

  it('keeps a transitive chain in one group, so a reused column still reserves width', () => {
    // A and C do not touch. B overlaps both. All three must agree on width,
    // or C renders full-width straight through B.
    const laid = layoutDayEvents(
      [at('a', '09:00', '10:00'), at('b', '09:30', '11:00'), at('c', '10:30', '12:00')],
      WINDOW,
    )
    expect(byId(laid, 'a').column).toBe(0)
    expect(byId(laid, 'b').column).toBe(1)
    expect(byId(laid, 'c').column).toBe(0)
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

  it('gives a zero-length event a visible height rather than none', () => {
    const [e] = layoutDayEvents([at('a', '09:00', '09:00')], WINDOW)
    expect(e!.heightPx).toBeGreaterThan(0)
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
