import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { RightRailCard } from './right-rail-card'

describe('RightRailCard', () => {
  it('titles the card with a level-2 heading, so it reads as a sibling of the journey card', () => {
    render(
      <RightRailCard title="Teamwork">
        <p>Study group update</p>
      </RightRailCard>,
    )
    expect(screen.getByRole('heading', { level: 2, name: 'Teamwork' })).toBeInTheDocument()
  })

  it('renders its children beneath the title', () => {
    render(
      <RightRailCard title="Course updates">
        <p>Assignment feedback posted</p>
      </RightRailCard>,
    )
    expect(screen.getByText('Assignment feedback posted')).toBeInTheDocument()
  })
})
