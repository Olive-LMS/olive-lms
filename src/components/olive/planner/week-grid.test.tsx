import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PlannerWeekGrid } from './week-grid'
import type { PlannerView, PlannerWeekDay } from '@/server/queries/planner'

const day = (over: Partial<PlannerWeekDay> = {}): PlannerWeekDay => ({
  dateIso: '2026-04-27',
  dayLabel: 'Mon',
  dayOfMonth: 27,
  events: [],
  ...over,
})

/**
 * A Monday-to-Friday week that crosses a month boundary (27–30 April, then
 * 1 May) — a real case a planner has to render, not a contrivance. It also
 * happens to be the fixture that keeps every test below honest: a
 * `dayOfMonth` sequence of `18, 19, 20, 21, 22` is indistinguishable from
 * `18 + i` computed off the array's own index, so a component that ignored
 * `day.dayOfMonth` entirely and derived the number from its position would
 * still render the right thing and every test would stay green. `27, 28,
 * 29, 30, 1` breaks that: `27 + i` gives `31` for Friday, not `1`, so only a
 * component that actually reads `day.dayOfMonth` gets Friday right.
 */
const view = (over: Partial<PlannerView> = {}): PlannerView => ({
  view: 'week',
  dateIso: '2026-04-29',
  dayHeading: 'Wednesday, 29 Apr 2026',
  weekHeading: 'Week of Monday, 27 Apr 2026 – Friday, 1 May 2026',
  hours: [
    { hour: 8, label: '08am', topPx: 0 },
    { hour: 9, label: '09am', topPx: 80 },
  ],
  dayEvents: [],
  weekDays: [
    day({ dateIso: '2026-04-27', dayLabel: 'Mon', dayOfMonth: 27 }),
    day({ dateIso: '2026-04-28', dayLabel: 'Tue', dayOfMonth: 28 }),
    day({
      dateIso: '2026-04-29',
      dayLabel: 'Wed',
      dayOfMonth: 29,
      // Two events on the same day — the day-grid's own analogous fixture
      // already covers a single day holding more than one event, and this
      // file needs its own version of that coverage: with only ever one
      // event per day anywhere in this fixture, a component reading
      // `day.events.slice(0, 1)` instead
      // of the full array would still pass every test below.
      events: [
        {
          id: 'e1',
          title: 'Foundations',
          kind: 'lecture',
          kindLabel: 'Lecture',
          timeLabel: '9am, 29 Apr',
          courseCode: 'PSY101',
          href: '/x',
          topPx: 85,
          heightPx: 150,
          column: 0,
          columnCount: 2,
        },
        {
          id: 'e3',
          title: 'Case Studies',
          kind: 'lecture',
          kindLabel: 'Lecture',
          timeLabel: '10am, 29 Apr',
          courseCode: 'PSY101',
          href: '/z',
          topPx: 105,
          heightPx: 150,
          column: 1,
          columnCount: 2,
        },
      ],
    }),
    day({ dateIso: '2026-04-30', dayLabel: 'Thu', dayOfMonth: 30 }),
    day({
      dateIso: '2026-05-01',
      dayLabel: 'Fri',
      dayOfMonth: 1,
      events: [
        {
          id: 'e2',
          title: 'Assessment Lab',
          kind: 'lab',
          kindLabel: 'Lab',
          timeLabel: '11am, 1 May',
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
  eventDates: ['2026-04-29', '2026-05-01'],
  gridHeightPx: 880,
  ...over,
})

/** The five weekdays' `dateIso`s, left to right — the order every positional check below reads against. */
const WEEK_ORDER = ['2026-04-27', '2026-04-28', '2026-04-29', '2026-04-30', '2026-05-01']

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
    expect(screen.getByText('Week of Monday, 27 Apr 2026 – Friday, 1 May 2026')).toBeInTheDocument()
  })

  it('labels each of the five day columns with its own weekday and date, correctly paired', () => {
    const { container } = render(<PlannerWeekGrid view={view()} />)
    const days: [string, string, number][] = [
      ['2026-04-27', 'Mon', 27],
      ['2026-04-28', 'Tue', 28],
      ['2026-04-29', 'Wed', 29],
      ['2026-04-30', 'Thu', 30],
      ['2026-05-01', 'Fri', 1],
    ]
    for (const [dateIso, dayLabel, dayOfMonth] of days) {
      const header = headerColumn(container, dateIso)
      expect(within(header).getByText(dayLabel)).toBeInTheDocument()
      expect(within(header).getByText(String(dayOfMonth))).toBeInTheDocument()
    }
  })

  // The pairing test above is keyed by `dateIso`, so it finds a matching
  // column wherever the column actually sits — it cannot tell "Monday is
  // the first column" from "Monday is somewhere." A component reversing
  // `weekDays` before rendering, or zipping the wrong label onto the wrong
  // date at a fixed position, passes it regardless. This instead reads the
  // header and event columns straight off the DOM in the order they were
  // rendered — a `querySelectorAll` walk, not a lookup by key — and checks
  // that order against WEEK_ORDER positionally, left to right.
  it('renders the five day columns left to right in Monday-to-Friday order, not merely findable by key', () => {
    const { container } = render(<PlannerWeekGrid view={view()} />)
    const headerOrder = Array.from(container.querySelectorAll('[data-week-day-header]')).map((el) =>
      el.getAttribute('data-week-day-header'),
    )
    const eventsOrder = Array.from(container.querySelectorAll('[data-week-day-events]')).map((el) =>
      el.getAttribute('data-week-day-events'),
    )
    expect(headerOrder).toEqual(WEEK_ORDER)
    expect(eventsOrder).toEqual(WEEK_ORDER)
  })

  // Every `dateIso`/`dayLabel`/`dayOfMonth` triple above is exactly what a
  // real Monday-to-Friday week produces — `getPlanner`'s own `WEEKDAY_LABELS`
  // (`src/server/queries/planner.ts`) always walks Monday through Friday in
  // array order, so `dayLabel` specifically
  // can never disagree with position for any real `PlannerWeekDay[]`, and
  // no realistic fixture can show this component reads `day.dayLabel`
  // rather than an internal `['Mon', 'Tue', …][i]` table. This fixture is
  // deliberately not realistic — nonsense labels no real week would ever
  // carry, `dayOfMonth` values with no arithmetic relationship to their own
  // index at all — for exactly that reason: it is the only way to show
  // the rendered text traces back to the prop, not to a lookup table or a
  // formula keyed on array position.
  it("renders exactly the label and date it was handed, never a value derived from a column's position", () => {
    const adversarial: PlannerWeekDay[] = [
      day({ dateIso: '2026-04-27', dayLabel: 'Zeta', dayOfMonth: 41 }),
      day({ dateIso: '2026-04-28', dayLabel: 'Yodel', dayOfMonth: 3 }),
      // Not entirely empty — an all-empty week renders the empty-week
      // message instead of the grid this test needs to inspect.
      day({
        dateIso: '2026-04-29',
        dayLabel: 'Xylo',
        dayOfMonth: 27,
        events: [
          {
            id: 'e1',
            title: 'Foundations',
            kind: 'lecture',
            kindLabel: 'Lecture',
            timeLabel: '9am, 29 Apr',
            courseCode: 'PSY101',
            href: '/x',
            topPx: 85,
            heightPx: 150,
            column: 0,
            columnCount: 1,
          },
        ],
      }),
      day({ dateIso: '2026-04-30', dayLabel: 'Wobble', dayOfMonth: 9 }),
      day({ dateIso: '2026-05-01', dayLabel: 'Vroom', dayOfMonth: 15 }),
    ]
    const { container } = render(<PlannerWeekGrid view={view({ weekDays: adversarial })} />)
    for (const { dateIso, dayLabel, dayOfMonth } of adversarial) {
      const header = headerColumn(container, dateIso)
      expect(within(header).getByText(dayLabel)).toBeInTheDocument()
      expect(within(header).getByText(String(dayOfMonth))).toBeInTheDocument()
    }
  })

  it("places each day's events in that day's own column, not every column, and drops none of a multi-event day", () => {
    const { container } = render(<PlannerWeekGrid view={view()} />)

    const wed = eventsColumn(container, '2026-04-29')
    expect(within(wed).getByText('Foundations')).toBeInTheDocument()
    expect(within(wed).getByText('Case Studies')).toBeInTheDocument()
    expect(
      within(eventsColumn(container, '2026-05-01')).getByText('Assessment Lab'),
    ).toBeInTheDocument()

    // None of the three empty days picked up an event that belongs elsewhere.
    for (const emptyDay of ['2026-04-27', '2026-04-28', '2026-04-30']) {
      const column = eventsColumn(container, emptyDay)
      expect(within(column).queryByText('Foundations')).toBeNull()
      expect(within(column).queryByText('Case Studies')).toBeNull()
      expect(within(column).queryByText('Assessment Lab')).toBeNull()
    }
    // Wednesday's own column doesn't also carry Friday's event, or vice versa.
    expect(within(wed).queryByText('Assessment Lab')).toBeNull()
    expect(within(eventsColumn(container, '2026-05-01')).queryByText('Foundations')).toBeNull()

    expect(screen.queryByText('Nothing scheduled this week.')).toBeNull()
  })

  it('draws the now-line only in the column for the day being viewed', () => {
    const { container } = render(<PlannerWeekGrid view={view()} />)
    expect(within(eventsColumn(container, '2026-04-29')).getByText(/12:30/)).toBeInTheDocument()
    for (const otherDay of ['2026-04-27', '2026-04-28', '2026-04-30', '2026-05-01']) {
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
            day({ dateIso: '2026-04-27', dayLabel: 'Mon', dayOfMonth: 27 }),
            day({ dateIso: '2026-04-28', dayLabel: 'Tue', dayOfMonth: 28 }),
            day({ dateIso: '2026-04-29', dayLabel: 'Wed', dayOfMonth: 29 }),
            day({ dateIso: '2026-04-30', dayLabel: 'Thu', dayOfMonth: 30 }),
            day({ dateIso: '2026-05-01', dayLabel: 'Fri', dayOfMonth: 1 }),
          ],
        })}
      />,
    )
    expect(screen.getByText('Nothing scheduled this week.')).toBeInTheDocument()
  })
})
