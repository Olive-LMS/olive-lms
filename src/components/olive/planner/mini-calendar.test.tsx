import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MiniCalendar } from './mini-calendar'

describe('MiniCalendar', () => {
  it('renders the month dateIso falls in', () => {
    render(<MiniCalendar dateIso="2026-05-20" eventDates={[]} />)
    expect(screen.getByRole('grid')).toBeInTheDocument()
    // 'May 2026' alone pins the month on screen — nearly every month has a
    // 20th, so checking only that '20' rendered would pass just as well
    // against whichever month `Calendar`'s own internal default happened to
    // pick if `dateIso` never reached it at all. Same reasoning
    // `calendar.test.tsx`'s own caption assertion documents.
    expect(screen.getByText('May 2026')).toBeInTheDocument()
    expect(screen.getByText('20')).toBeInTheDocument()
  })

  it('marks the days named in eventDates with a dot, and no other day', () => {
    // Two non-adjacent dates, not one: a single-date fixture can't tell
    // "reads eventDates" apart from "always dots this one hardcoded day".
    // '15' names a real day in the same month that carries no event, so its
    // absence of a dot is asserted directly rather than left implicit.
    render(<MiniCalendar dateIso="2026-05-20" eventDates={['2026-05-05', '2026-05-20']} />)
    expect(screen.getByText('5')).toHaveAttribute('data-has-event', 'true')
    expect(screen.getByText('20')).toHaveAttribute('data-has-event', 'true')
    expect(screen.getByText('15')).not.toHaveAttribute('data-has-event')
  })

  it('paints the dot itself, not only the data attribute that names it', () => {
    render(<MiniCalendar dateIso="2026-05-20" eventDates={['2026-05-20']} />)
    expect(screen.getByText('20').className).toContain('after:bg-olive')
    expect(screen.getByText('15').className).not.toContain('after:bg-olive')
  })

  it('gives an event day text an assistive technology can reach, not colour alone', () => {
    render(<MiniCalendar dateIso="2026-05-20" eventDates={['2026-05-20']} />)
    expect(screen.getByText('20')).toHaveAccessibleName(/scheduled/i)
  })

  it('says nothing extra about a day with no event', () => {
    render(<MiniCalendar dateIso="2026-05-20" eventDates={['2026-05-20']} />)
    expect(screen.getByText('15')).not.toHaveAccessibleName(/scheduled/i)
  })

  // `Calendar` has no separate "selected day" concept — only `today`, which
  // this file repurposes to mean "the day the planner is currently
  // showing" (`dateIso` is the only date `MiniCalendar` is ever given).
  // Dropping `today` from the `<Calendar>` call would leave the grid
  // rendering `dateIso`'s month with no day picked out at all, silently.
  it('marks the day being viewed with the same audited pair Calendar uses for today', () => {
    render(<MiniCalendar dateIso="2026-05-20" eventDates={[]} />)
    expect(screen.getByText('20')).toHaveClass('bg-pill-blue', 'text-pill-blue-foreground')
  })
})
