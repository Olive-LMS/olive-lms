import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Card, CardHeader, CardTitle, CardContent } from './card'

describe('Card', () => {
  it('renders its composed parts', () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>Lesson 5</CardTitle>
        </CardHeader>
        <CardContent>Photosynthesis</CardContent>
      </Card>,
    )
    expect(screen.getByText('Lesson 5')).toBeInTheDocument()
    expect(screen.getByText('Photosynthesis')).toBeInTheDocument()
  })
})

describe('CardTitle', () => {
  it('renders an h3 by default, as it always has', () => {
    render(<CardTitle>Lesson 5</CardTitle>)
    expect(screen.getByRole('heading', { name: 'Lesson 5', level: 3 })).toBeInTheDocument()
  })

  it('renders at the level the caller asks for, so a page can keep its outline', () => {
    render(<CardTitle level={2}>Lesson 5</CardTitle>)
    expect(screen.getByRole('heading', { name: 'Lesson 5', level: 2 })).toBeInTheDocument()
  })

  it('keeps its styling at every level', () => {
    render(<CardTitle level={4}>Lesson 5</CardTitle>)
    expect(screen.getByRole('heading', { level: 4 })).toHaveClass('font-bold')
  })

  it('merges a caller-supplied className without dropping its own classes', () => {
    render(
      <CardTitle level={2} className="mb-0">
        Lesson 5
      </CardTitle>,
    )
    const heading = screen.getByRole('heading', { level: 2 })
    expect(heading).toHaveClass('mb-0')
    expect(heading).toHaveClass('text-foreground')
  })
})
