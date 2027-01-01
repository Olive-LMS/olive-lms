import { render, screen } from '@/test/render'
import { describe, expect, it } from 'vitest'
import { PlannerDayGrid } from './day-grid'
import type { PlannerView } from '@/server/queries/planner'

const view = (over: Partial<PlannerView> = {}): PlannerView => ({
  view: 'day',
  dateIso: '2026-05-20',
  startsAt: '2026-05-20T00:00:00.000Z',
  week: { start: '2026-05-18T00:00:00.000Z', end: '2026-05-22T00:00:00.000Z' },
  hours: [
    { at: '2026-05-20T08:00:00.000Z', topPx: 0 },
    { at: '2026-05-20T09:00:00.000Z', topPx: 80 },
  ],
  dayEvents: [
    {
      id: 'e1',
      title: 'Foundations',
      kind: 'lecture',
      startsAt: '2026-05-20T09:00:00.000Z',
      courseCode: 'PSY101',
      href: '/x',
      topPx: 85,
      heightPx: 150,
      column: 0,
      columnCount: 1,
    },
  ],
  weekDays: [],
  nowLine: { topPx: 360, at: '2026-05-20T12:30:00.000Z' },
  eventDates: ['2026-05-20'],
  gridHeightPx: 880,
  ...over,
})

describe('PlannerDayGrid', () => {
  it('heads the grid with the day being viewed', () => {
    render(<PlannerDayGrid view={view()} />)
    expect(screen.getByText('Wednesday, May 20, 2026')).toBeInTheDocument()
  })

  it('labels every hour it was given', () => {
    render(<PlannerDayGrid view={view()} />)
    expect(screen.getByText('8 AM')).toBeInTheDocument()
    expect(screen.getByText('9 AM')).toBeInTheDocument()
  })

  it('is as tall as the grid it was given, not as tall as its contents', () => {
    const { container } = render(<PlannerDayGrid view={view()} />)
    expect(container.querySelector('[data-day-events]')).toHaveStyle({ height: '880px' })
  })

  it('draws the now-line when there is one', () => {
    render(<PlannerDayGrid view={view()} />)
    expect(screen.getByText(/12:30/)).toBeInTheDocument()
  })

  it('draws no now-line on a day that is not today', () => {
    render(<PlannerDayGrid view={view({ nowLine: null })} />)
    expect(screen.queryByText(/12:30/)).toBeNull()
  })

  it('says so when the day is empty rather than showing a blank grid', () => {
    render(<PlannerDayGrid view={view({ dayEvents: [] })} />)
    expect(screen.getByText('Nothing scheduled today.')).toBeInTheDocument()
  })
})
