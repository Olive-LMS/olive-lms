import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PlannerWeekGrid } from './week-grid'
import type { PlannerView, PlannerWeekDay } from '@/server/queries/planner'

const day = (over: Partial<PlannerWeekDay> = {}): PlannerWeekDay => ({
  dateIso: '2026-05-18',
  dayLabel: 'Mon',
  dayOfMonth: 18,
  events: [],
  ...over,
})

const view = (over: Partial<PlannerView> = {}): PlannerView => ({
  view: 'week',
  dateIso: '2026-05-20',
  dayHeading: 'Wednesday, 20 May 2026',
  weekHeading: 'Week of Monday, 18 May 2026 – Friday, 22 May 2026',
  hours: [
    { hour: 8, label: '08am', topPx: 0 },
    { hour: 9, label: '09am', topPx: 80 },
  ],
  dayEvents: [],
  weekDays: [
    day({ dateIso: '2026-05-18', dayLabel: 'Mon', dayOfMonth: 18 }),
    day({ dateIso: '2026-05-19', dayLabel: 'Tue', dayOfMonth: 19 }),
    day({
      dateIso: '2026-05-20',
      dayLabel: 'Wed',
      dayOfMonth: 20,
      events: [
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
    }),
    day({ dateIso: '2026-05-21', dayLabel: 'Thu', dayOfMonth: 21 }),
    day({
      dateIso: '2026-05-22',
      dayLabel: 'Fri',
      dayOfMonth: 22,
      events: [
        {
          id: 'e2',
          title: 'Assessment Lab',
          kind: 'lab',
          kindLabel: 'Lab',
          timeLabel: '11am, 22 May',
          courseCode: 'PSY101',
          href: '/y',
          topPx: 245,
          heightPx: 70,
          column: 0,
          columnCount: 1,
        },
      ],
    }),
  ],
  nowLine: { topPx: 360, timeLabel: '12:30' },
  eventDates: ['2026-05-20', '2026-05-22'],
  gridHeightPx: 880,
  ...over,
})

/** The day column keyed on `dateIso`, scoped so a query can't wander into a sibling column. */
function eventsColumn(container: HTMLElement, dateIso: string): HTMLElement {
  const el = container.querySelector(`[data-week-day-events="${dateIso}"]`)
  if (!el) throw new Error(`no events column for ${dateIso}`)
  return el as HTMLElement
}

function headerColumn(container: HTMLElement, dateIso: string): HTMLElement {
  const el = container.querySelector(`[data-week-day-header="${dateIso}"]`)
  if (!el) throw new Error(`no header column for ${dateIso}`)
  return el as HTMLElement
}

describe('PlannerWeekGrid', () => {
  it('heads the grid with the week being viewed', () => {
    render(<PlannerWeekGrid view={view()} />)
    expect(
      screen.getByText('Week of Monday, 18 May 2026 – Friday, 22 May 2026'),
    ).toBeInTheDocument()
  })

  it('labels each of the five day columns with its own weekday and date, correctly paired', () => {
    const { container } = render(<PlannerWeekGrid view={view()} />)
    const days: [string, string, number][] = [
      ['2026-05-18', 'Mon', 18],
      ['2026-05-19', 'Tue', 19],
      ['2026-05-20', 'Wed', 20],
      ['2026-05-21', 'Thu', 21],
      ['2026-05-22', 'Fri', 22],
    ]
    for (const [dateIso, dayLabel, dayOfMonth] of days) {
      const header = headerColumn(container, dateIso)
      expect(within(header).getByText(dayLabel)).toBeInTheDocument()
      expect(within(header).getByText(String(dayOfMonth))).toBeInTheDocument()
    }
  })

  it("places each day's events in that day's own column, not every column", () => {
    const { container } = render(<PlannerWeekGrid view={view()} />)

    expect(
      within(eventsColumn(container, '2026-05-20')).getByText('Foundations'),
    ).toBeInTheDocument()
    expect(
      within(eventsColumn(container, '2026-05-22')).getByText('Assessment Lab'),
    ).toBeInTheDocument()

    // Neither event belongs to Monday, Tuesday, or Thursday — none of them scheduled anything.
    for (const emptyDay of ['2026-05-18', '2026-05-19', '2026-05-21']) {
      const column = eventsColumn(container, emptyDay)
      expect(within(column).queryByText('Foundations')).toBeNull()
      expect(within(column).queryByText('Assessment Lab')).toBeNull()
    }
    // Wednesday's own column doesn't also carry Friday's event, or vice versa.
    expect(within(eventsColumn(container, '2026-05-20')).queryByText('Assessment Lab')).toBeNull()
    expect(within(eventsColumn(container, '2026-05-22')).queryByText('Foundations')).toBeNull()

    expect(screen.queryByText('Nothing scheduled this week.')).toBeNull()
  })

  it('draws the now-line only in the column for the day being viewed', () => {
    const { container } = render(<PlannerWeekGrid view={view()} />)
    expect(within(eventsColumn(container, '2026-05-20')).getByText(/12:30/)).toBeInTheDocument()
    for (const otherDay of ['2026-05-18', '2026-05-19', '2026-05-21', '2026-05-22']) {
      expect(within(eventsColumn(container, otherDay)).queryByText(/12:30/)).toBeNull()
    }
  })

  it('draws no now-line on a week that does not hold today', () => {
    render(<PlannerWeekGrid view={view({ nowLine: null })} />)
    expect(screen.queryByText(/12:30/)).toBeNull()
  })

  it('says so when the whole week is empty rather than showing a blank grid', () => {
    render(
      <PlannerWeekGrid
        view={view({
          weekDays: [
            day({ dateIso: '2026-05-18', dayLabel: 'Mon', dayOfMonth: 18 }),
            day({ dateIso: '2026-05-19', dayLabel: 'Tue', dayOfMonth: 19 }),
            day({ dateIso: '2026-05-20', dayLabel: 'Wed', dayOfMonth: 20 }),
            day({ dateIso: '2026-05-21', dayLabel: 'Thu', dayOfMonth: 21 }),
            day({ dateIso: '2026-05-22', dayLabel: 'Fri', dayOfMonth: 22 }),
          ],
        })}
      />,
    )
    expect(screen.getByText('Nothing scheduled this week.')).toBeInTheDocument()
  })
})
