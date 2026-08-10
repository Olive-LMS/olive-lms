import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PlannerFilters } from './planner-filters'

describe('PlannerFilters', () => {
  it('offers the four filters the design shows', () => {
    render(<PlannerFilters dateIso="2026-05-20" view="day" activeKind="all" />)
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual([
      'All',
      'Lectures',
      'Labs',
      'Exams',
    ])
  })

  it('keeps the day and the view when the filter changes', () => {
    render(<PlannerFilters dateIso="2026-05-21" view="week" activeKind="all" />)
    expect(screen.getByRole('link', { name: 'Labs' })).toHaveAttribute(
      'href',
      '/planner?view=week&date=2026-05-21&kind=lab',
    )
  })

  it('marks the active filter for assistive technology, not only in colour', () => {
    render(<PlannerFilters dateIso="2026-05-20" view="day" activeKind="lab" />)
    expect(screen.getByRole('link', { name: 'Labs' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('link', { name: 'All' })).not.toHaveAttribute('aria-current')
  })

  it('omits the design’s Filters chip, which opens nothing', () => {
    render(<PlannerFilters dateIso="2026-05-20" view="day" activeKind="all" />)
    expect(screen.queryByText('Filters')).toBeNull()
  })

  // aria-current alone proves the active chip is marked *some* way, not
  // which fill it is marked with. The design's own `.filter-chip.active`
  // paints `var(--olive)`, measured elsewhere in this codebase
  // (`theme.css`'s comment on `--primary`) at 2.50:1 against white text —
  // under WCAG AA's 4.5:1 floor for this chip's 12px label. Checking the
  // class directly is what stops that raw value from silently coming back.
  it('paints the active chip with the audited --primary fill, not the failing --olive', () => {
    render(<PlannerFilters dateIso="2026-05-20" view="day" activeKind="lab" />)
    const classes = screen.getByRole('link', { name: 'Labs' }).className.split(' ')
    expect(classes).toContain('bg-primary')
    expect(classes).toContain('text-primary-foreground')
    expect(classes).not.toContain('bg-olive')
  })

  // A chip that dropped `view` or `date` from its href would silently move
  // the reader to another day, or another view, the moment they touched a
  // filter — a real bug a user hits, not a theoretical one. Checking only
  // the "Labs" chip (the test above) leaves
  // the other three chips' hrefs unasserted; a mutation that broke only
  // "All", "Lectures", or "Exams" would pass every test above. This reads
  // all four hrefs, in order, from one render — a positional array
  // comparison, not four separate lookups-by-name that would each only
  // prove its own chip and stay silent about the rest — and uses a `view`
  // other than the default ('week') so a chip that silently fell back to
  // 'day' instead of threading the prop through would also be caught.
  it('carries the current view and date on every chip, not only the one a single lookup happens to check', () => {
    render(<PlannerFilters dateIso="2026-06-03" view="week" activeKind="lab" />)
    const hrefs = screen.getAllByRole('link').map((l) => l.getAttribute('href'))
    expect(hrefs).toEqual([
      '/planner?view=week&date=2026-06-03&kind=all',
      '/planner?view=week&date=2026-06-03&kind=lecture',
      '/planner?view=week&date=2026-06-03&kind=lab',
      '/planner?view=week&date=2026-06-03&kind=exam',
    ])
  })

  // "marks the active filter for assistive technology" above only ever
  // exercises 'lab' as the active kind, alongside 'all' staying inactive in
  // the same render. A chip-to-kind mapping bug affecting only 'lecture' or
  // 'exam' — the two kinds no other test in this file marks active — would
  // pass every assertion above it.
  it.each([
    ['all', 'All'],
    ['lecture', 'Lectures'],
    ['lab', 'Labs'],
    ['exam', 'Exams'],
  ] as const)('marks only the %s chip active, never more than one at a time', (kind, label) => {
    render(<PlannerFilters dateIso="2026-05-20" view="day" activeKind={kind} />)
    const active = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'true')
      .map((link) => link.textContent)
    expect(active).toEqual([label])
  })
})
