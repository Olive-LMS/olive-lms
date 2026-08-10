import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PlannerDayGrid } from './day-grid'
import type { PlannerView } from '@/server/queries/planner'

const view = (over: Partial<PlannerView> = {}): PlannerView => ({
  view: 'day',
  dateIso: '2026-05-20',
  dayHeading: 'Wednesday, 20 May 2026',
  weekHeading: 'Week of Monday, 18 May 2026 – Friday, 22 May 2026',
  hours: [
    { hour: 8, label: '08am', topPx: 0 },
    { hour: 9, label: '09am', topPx: 80 },
  ],
  dayEvents: [
    {
      id: 'e1',
      title: 'Foundations',
      kind: 'lecture',
      kindLabel: 'Lecture',
      timeLabel: '9am, 20 May',
      courseCode: 'PSY101',
      href: '/x',
      topPx: 85,
      heightPx: 150,
      column: 0,
      columnCount: 1,
    },
  ],
  weekDays: [],
  nowLine: { topPx: 360, timeLabel: '12:30' },
  eventDates: ['2026-05-20'],
  gridHeightPx: 880,
  ...over,
})

describe('PlannerDayGrid', () => {
  it('heads the grid with the day being viewed', () => {
    render(<PlannerDayGrid view={view()} />)
    expect(screen.getByText('Wednesday, 20 May 2026')).toBeInTheDocument()
  })

  it('labels every hour it was given', () => {
    render(<PlannerDayGrid view={view()} />)
    expect(screen.getByText('08am')).toBeInTheDocument()
    expect(screen.getByText('09am')).toBeInTheDocument()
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
