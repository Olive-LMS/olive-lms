import { render, screen, within } from '@/test/render'
import { describe, expect, it } from 'vitest'
import { Accordion } from '@/components/ui/accordion'
import { GradeWeek, gradeWeekAccordionValue } from './grade-week'
import type { GradeWeekView } from '@/server/derive/grade-weeks'

const week = (over: Partial<GradeWeekView> = {}): GradeWeekView => ({
  weekNumber: 3,
  percent: 95,
  isPassing: true,
  items: [
    {
      id: 'i1',
      name: 'Assignment 1',
      categoryName: 'Assignments',
      pointsPossible: 40,
      points: 36,
      percent: 90,
      weight: 40,
      isPassing: true,
      feedback: 'In-depth analysis',
    },
  ],
  ...over,
})

/**
 * `GradeWeek` renders one `AccordionItem`, not a root of its own — it is
 * meant to sit inside a caller-provided, shared `Accordion type="multiple"`,
 * the same root `GradesPage` itself stands up for the whole week list. This
 * gives every test the minimal version of that root, opened on the one week
 * under test, rather than each reaching for its own private one.
 */
function renderOpen(view: GradeWeekView) {
  return render(
    <Accordion type="multiple" defaultValue={[gradeWeekAccordionValue(view.weekNumber)]}>
      <GradeWeek week={view} />
    </Accordion>,
  )
}

describe('GradeWeek', () => {
  it('names the week and rounds its percentage for display', () => {
    renderOpen(week({ percent: 94.6 }))
    expect(screen.getByText('Week 3')).toBeInTheDocument()
    expect(screen.getByText('95%')).toBeInTheDocument()
  })

  it('renders a real table with a header row', () => {
    renderOpen(week())
    expect(screen.getByRole('columnheader', { name: 'Grade item' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Assignment 1' })).toBeInTheDocument()
  })

  it('shows a graded item its own grade, range, percentage, status, weightage, and feedback, in column order', () => {
    renderOpen(week())
    const row = screen.getByRole('cell', { name: 'Assignment 1' }).closest('tr')
    const cells = within(row!).getAllByRole('cell')
    expect(cells.map((cell) => cell.textContent)).toEqual([
      'Assignment 1',
      '36',
      '0 - 40',
      '90%',
      '',
      '40%',
      'In-depth analysis',
    ])
    expect(within(cells[4]!).getByLabelText('Passed')).toBeInTheDocument()
  })

  it('shows a weight that is not a whole number as it was set', () => {
    renderOpen(week({ items: [{ ...week().items[0]!, weight: 12.5 }] }))
    expect(screen.getByRole('cell', { name: '12.5%' })).toBeInTheDocument()
  })

  it('shows an ungraded item as pending rather than as a zero', () => {
    const pending = week({
      percent: null,
      isPassing: null,
      items: [
        { ...week().items[0]!, points: null, percent: null, isPassing: null, feedback: null },
      ],
    })
    renderOpen(pending)
    expect(screen.getByRole('cell', { name: 'Not yet graded' })).toBeInTheDocument()
    expect(screen.queryByText('0%')).toBeNull()
  })

  it('gives a pending week no pass badge at all', () => {
    renderOpen(week({ percent: null, isPassing: null }))
    expect(screen.queryByText('Passed')).toBeNull()
    expect(screen.queryByText('Not passed')).toBeNull()
  })

  it('labels a failing week', () => {
    renderOpen(week({ percent: 22, isPassing: false }))
    expect(screen.getByText('Not passed')).toBeInTheDocument()
  })

  it('keeps the week badge word in --foreground, not --primary or --destructive', () => {
    renderOpen(week({ isPassing: true }))
    expect(screen.getByText('Passed')).toHaveClass('text-foreground')
    expect(screen.getByText('Passed')).not.toHaveClass('text-primary', 'text-destructive')
  })
})
