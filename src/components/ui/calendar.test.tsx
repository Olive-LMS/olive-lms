import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Calendar } from './calendar'

const MAY = new Date(Date.UTC(2026, 4, 1))

describe('Calendar', () => {
  it('renders the month it is given as a grid', () => {
    render(<Calendar month={MAY} />)
    expect(screen.getByRole('grid')).toBeInTheDocument()
    expect(screen.getByText('20')).toBeInTheDocument()
    // `getByText('20')` alone doesn't pin which month rendered — nearly
    // every month has a 20th, so it would pass just as well against
    // whatever month today happens to fall in if `month` never reached
    // DayPicker at all. The caption is what actually proves May 2026 is
    // the month on screen.
    expect(screen.getByText('May 2026')).toBeInTheDocument()
  })

  it('carries the data-slot every primitive in this codebase carries', () => {
    const { container } = render(<Calendar month={MAY} />)
    expect(container.querySelector('[data-slot="calendar"]')).not.toBeNull()
  })

  // react-day-picker 10.0.1 never renders a caller's custom `modifiers` as a
  // data attribute on its own — read from its actual source
  // (createGetModifiers.js, DayPicker.js), it only folds them into a day
  // cell's class list. `CalendarDay` in calendar.tsx adds the data
  // attribute this assertion checks; without it, DayPicker's own DOM has
  // nothing named `data-has-event` at all.
  it('marks the days a modifier names, so the caller can dot them', () => {
    render(<Calendar month={MAY} modifiers={{ hasEvent: [new Date(Date.UTC(2026, 4, 20))] }} />)
    expect(screen.getByText('20').closest('[data-day]')).toHaveAttribute('data-has-event', 'true')
  })

  it("starts the week on Monday, not react-day-picker's own Sunday default", () => {
    const { container } = render(<Calendar month={MAY} />)
    const headers = Array.from(container.querySelectorAll('th')).map((th) => th.textContent)
    expect(headers).toEqual(['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'])
  })

  // Without an explicit `showOutsideDays`, react-day-picker hides the
  // surrounding month's days entirely — an empty cell, not a muted one.
  // April 27 2026 is the Monday that opens the week May 1 falls in, so it
  // is always the first outside cell this grid renders.
  it("shows the surrounding month's days, muted, instead of leaving blank cells", () => {
    const { container } = render(<Calendar month={MAY} />)
    const outsideDay = container.querySelector('[data-outside="true"]')
    // Not asserting `data-hidden` separately: react-day-picker drives that
    // attribute and this cell's empty-vs-populated content from the same
    // internal flag, so nothing this wrapper owns can make the two
    // disagree — a hidden cell is already caught by the text-content
    // assertion below.
    expect(outsideDay).toHaveTextContent('27')
    expect(outsideDay).toHaveClass('text-muted-foreground-subtle')
  })

  it('themes the weekday header row from tokens, not a literal size or colour', () => {
    const { container } = render(<Calendar month={MAY} />)
    expect(container.querySelector('th')).toHaveClass(
      'text-muted-foreground-subtle',
      'text-[10px]',
      'font-bold',
    )
  })

  // --pill-blue, not --accent-blue: --accent-blue measures 3.88:1 against
  // --background/--card and fails AA behind text.
  it('marks today with the audited pill-blue pair, not the failing accent-blue', () => {
    render(<Calendar month={MAY} today={new Date(Date.UTC(2026, 4, 20))} />)
    expect(screen.getByText('20')).toHaveClass('bg-pill-blue', 'text-pill-blue-foreground')
  })

  it('sizes a plain day cell at 12px with the rounded-xs radius token', () => {
    render(<Calendar month={MAY} />)
    expect(screen.getByText('15')).toHaveClass('text-xs', 'rounded-xs')
  })
})
