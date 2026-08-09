import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ScoreRing } from './score-ring'

describe('ScoreRing', () => {
  it('reads as one labelled value rather than two loose strings', () => {
    render(<ScoreRing value="B+" label="Course grade" tone="yellow" />)
    expect(screen.getByRole('group', { name: 'Course grade' })).toHaveTextContent('B+')
  })

  it('renders an em-dash as a value like any other', () => {
    render(<ScoreRing value="—" label="Course grade" tone="yellow" />)
    expect(screen.getByRole('group', { name: 'Course grade' })).toHaveTextContent('—')
  })

  it('borders the default tone from the theme-aware pair, not the brand-fixed one', () => {
    render(<ScoreRing value="In-progress" label="Course status" />)
    expect(screen.getByRole('group', { name: 'Course status' })).toHaveClass('border-accent')
  })

  it('borders the yellow tone from the audited pill pair', () => {
    render(<ScoreRing value="B+" label="Course grade" tone="yellow" />)
    expect(screen.getByRole('group', { name: 'Course grade' })).toHaveClass('border-pill-yellow')
  })
})
