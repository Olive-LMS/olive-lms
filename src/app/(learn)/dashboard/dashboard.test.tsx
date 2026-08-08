import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import DashboardPage from './page'

describe('DashboardPage', () => {
  it('renders the current week label and one column per scheduled unit, titled from the fixtures', async () => {
    render(await DashboardPage())
    expect(screen.getByText('Week 7 · May 18–24')).toBeInTheDocument()
    // Both real unit titles from src/fixtures/content.ts, not placeholder
    // copy — PSY101's unit 6 and unit 7 are the only units with calendar
    // events in REFERENCE_NOW's week (see src/fixtures/activity.ts).
    expect(
      screen.getByRole('heading', { level: 2, name: 'Early intervention in Psychotherapy' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 2, name: 'Therapeutic Approaches and Outcomes' }),
    ).toBeInTheDocument()
  })
})
