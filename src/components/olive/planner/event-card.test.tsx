import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PlannerEventCard } from './event-card'
import type { PlannerEvent } from '@/server/queries/planner'

const event = (over: Partial<PlannerEvent> = {}): PlannerEvent => ({
  id: 'e1',
  title: 'Foundations of Early Intervention',
  kind: 'lecture',
  kindLabel: 'Lecture',
  timeLabel: '9am, 20 May',
  courseCode: 'PSY101',
  href: '/courses/crs_psy101',
  topPx: 85,
  heightPx: 150,
  column: 0,
  columnCount: 1,
  ...over,
})

describe('PlannerEventCard', () => {
  it('is a link carrying the time, the kind, and the title in its name', () => {
    render(<PlannerEventCard event={event()} />)
    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('href', '/courses/crs_psy101')
    expect(link).toHaveAccessibleName(/Lecture/)
    expect(link).toHaveAccessibleName(/Foundations of Early Intervention/)
  })

  it('positions itself from the geometry it is given, not from its own arithmetic', () => {
    render(<PlannerEventCard event={event({ topPx: 245, heightPx: 70 })} />)
    expect(screen.getByRole('link')).toHaveStyle({ top: '245px', height: '70px' })
  })

  it('takes the full width when nothing collides with it', () => {
    render(<PlannerEventCard event={event({ column: 0, columnCount: 1 })} />)
    expect(screen.getByRole('link')).toHaveStyle({ left: '0%', width: '100%' })
  })

  it('takes half the width and shifts right when one event collides', () => {
    render(<PlannerEventCard event={event({ column: 1, columnCount: 2 })} />)
    expect(screen.getByRole('link')).toHaveStyle({ left: '50%', width: '50%' })
  })

  // The two tests above both put columnCount at exactly column + 1, so
  // width (100 / columnCount) always lands on the same number as
  // left (column / columnCount * 100) already did. That degeneracy
  // cannot tell the real formula apart from `width: 100 - left` (reusing
  // the left percentage instead of computing width on its own), or from a
  // `column === 0` ternary that hardcodes both values and never reads
  // columnCount at all. An interior column — not first, not last — with
  // its own columnCount is the smallest fixture where those wrong answers
  // stop lining up with the right one: column 2 of 4 gives left 50% from
  // one computation and width 25% from the other, genuinely different
  // numbers neither wrong formula produces.
  it('computes left and width independently for an interior column', () => {
    render(<PlannerEventCard event={event({ column: 2, columnCount: 4 })} />)
    expect(screen.getByRole('link')).toHaveStyle({ left: '50%', width: '25%' })
  })

  it.each([
    ['lecture', 'Lecture'],
    ['lab', 'Lab'],
    ['exam', 'Exam'],
  ] as const)('badges a %s', (kind, label) => {
    render(<PlannerEventCard event={event({ kind, kindLabel: label })} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })

  it('never paints a kind badge with --olive behind white', () => {
    const { container } = render(
      <PlannerEventCard event={event({ kind: 'lab', kindLabel: 'Lab' })} />,
    )
    expect(container.innerHTML).not.toMatch(/\bbg-olive\b/)
  })

  // The tests above prove a kind badge exists and carries its label text —
  // neither proves it carries the *right colour*. Swapping the
  // kind → variant mapping (lecture and exam, say) would still leave every
  // assertion above green, since none of them reads which `Badge` variant
  // rendered. Each case here is anchored to the one badge that carries that
  // kind's own label text, not to the card as a whole, so a mapping shuffle
  // that moved a colour to the wrong kind fails on exactly that kind's row.
  it.each([
    ['lecture', 'Lecture', 'bg-pill-blue'],
    ['lab', 'Lab', 'bg-primary'],
    ['exam', 'Exam', 'bg-destructive'],
    ['assignment-due', 'Assignment', 'bg-pill-yellow'],
  ] as const)(
    'paints the %s badge in its audited pair, not a neighbour’s',
    (kind, label, expectedClass) => {
      render(<PlannerEventCard event={event({ kind, kindLabel: label })} />)
      expect(screen.getByText(label)).toHaveClass(expectedClass)
    },
  )

  it('paints the time on the dark pill, not the kind pill', () => {
    render(<PlannerEventCard event={event()} />)
    expect(screen.getByText('9am, 20 May')).toHaveClass('bg-pill-dark')
  })

  // A narrow lane — the week grid's own day columns, not the day grid's
  // wide one — can squeeze this card well below the width its two badges
  // and their gap want. Without a way to stop content escaping the card's
  // own box, the row overflows past the card's right edge and, in a narrow
  // enough neighbour, bleeds into the day column beside it: confirmed by
  // rendering the pair in a real browser at week-grid column widths before
  // this class existed, screenshotted, and watched with `overflow-hidden`
  // removed — see `docs/notes/planner-grades-notifications.md`.
  it("clips its own content at its own edge, rather than letting it escape into a neighbour's column", () => {
    render(<PlannerEventCard event={event({ column: 1, columnCount: 2 })} />)
    expect(screen.getByRole('link')).toHaveClass('overflow-hidden')
  })

  // `toHaveAccessibleName` above can pass from `aria-label` alone, even if
  // the title or course code were never actually painted as visible text —
  // aria-label overrides the browser's default name computation entirely,
  // so it does not prove anything about the rendered DOM besides the
  // attribute's own string. This anchors to the visible nodes directly.
  it('shows the title and course code as visible text, not only inside the link name', () => {
    render(<PlannerEventCard event={event()} />)
    expect(screen.getByText('Foundations of Early Intervention')).toBeInTheDocument()
    expect(screen.getByText('PSY101')).toBeInTheDocument()
  })
})
