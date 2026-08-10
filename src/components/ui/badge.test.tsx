import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Badge } from './badge'

describe('Badge', () => {
  it('renders its content', () => {
    render(<Badge>Lesson 5</Badge>)
    expect(screen.getByText('Lesson 5')).toBeInTheDocument()
  })

  it('is pill-shaped', () => {
    render(<Badge>Lesson 5</Badge>)
    expect(screen.getByText('Lesson 5')).toHaveClass('rounded-full')
  })

  it('supports every handoff pill colour', () => {
    const variants = ['dark', 'mint', 'green', 'red', 'blue', 'yellow', 'grey'] as const
    for (const variant of variants) {
      const { unmount } = render(<Badge variant={variant}>{variant}</Badge>)
      expect(screen.getByText(variant)).toBeInTheDocument()
      unmount()
    }
  })

  it('wires each variant to its own background token, not a shared or wrong one', () => {
    const cases: Array<
      [
        variant: 'default' | 'dark' | 'mint' | 'green' | 'red' | 'blue' | 'yellow' | 'grey',
        backgroundClass: string,
      ]
    > = [
      ['default', 'bg-muted'],
      ['dark', 'bg-pill-dark'],
      ['mint', 'bg-secondary'],
      ['green', 'bg-primary'],
      ['red', 'bg-destructive'],
      ['blue', 'bg-pill-blue'],
      ['yellow', 'bg-pill-yellow'],
      ['grey', 'bg-pill-grey'],
    ]
    for (const [variant, backgroundClass] of cases) {
      const { unmount } = render(<Badge variant={variant}>{variant}</Badge>)
      expect(screen.getByText(variant)).toHaveClass(backgroundClass)
      unmount()
    }
  })
})
