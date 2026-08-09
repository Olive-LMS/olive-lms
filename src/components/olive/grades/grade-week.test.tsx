import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { GradeWeek } from './grade-week'
import type { GradeWeekView } from '@/server/derive/grade-weeks'

const week = (over: Partial<GradeWeekView> = {}): GradeWeekView => ({
  weekNumber: 3,
  percent: 95,
  isPassing: true,
  items: [{
    id: 'i1', name: 'Assignment 1', categoryName: 'Assignments', pointsPossible: 40,
    points: 38, rangeLabel: '0 - 40', percent: 95, weightLabel: '40%',
    isPassing: true, feedback: 'In-depth analysis',
  }],
  ...over,
})

describe('GradeWeek', () => {
  it('names the week and rounds its percentage for display', () => {
    render(<GradeWeek week={week({ percent: 94.6 })} defaultOpen />)
    expect(screen.getByText('Week 3')).toBeInTheDocument()
    expect(screen.getByText('95%')).toBeInTheDocument()
  })

  it('renders a real table with a header row', () => {
    render(<GradeWeek week={week()} defaultOpen />)
    expect(screen.getByRole('columnheader', { name: 'Grade item' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Assignment 1' })).toBeInTheDocument()
  })

  it('shows an ungraded item as pending rather than as a zero', () => {
    const pending = week({
      percent: null, isPassing: null,
      items: [{ ...week().items[0]!, points: null, percent: null, isPassing: null, feedback: null }],
    })
    render(<GradeWeek week={pending} defaultOpen />)
    expect(screen.getByRole('cell', { name: 'Not yet graded' })).toBeInTheDocument()
    expect(screen.queryByText('0%')).toBeNull()
  })

  it('gives a pending week no pass badge at all', () => {
    render(<GradeWeek week={week({ percent: null, isPassing: null })} defaultOpen />)
    expect(screen.queryByText('Passed')).toBeNull()
    expect(screen.queryByText('Not passed')).toBeNull()
  })

  it('labels a failing week', () => {
    render(<GradeWeek week={week({ percent: 22, isPassing: false })} defaultOpen />)
    expect(screen.getByText('Not passed')).toBeInTheDocument()
  })
})
