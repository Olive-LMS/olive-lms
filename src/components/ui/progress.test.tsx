import { describe, it, expect } from 'vitest'
import { render, screen } from '@/test/render'
import { Progress } from './progress'

describe('Progress', () => {
  it('exposes its value to assistive technology', () => {
    render(<Progress value={70} aria-label="Course progress" />)
    const bar = screen.getByRole('progressbar', { name: 'Course progress' })
    expect(bar).toHaveAttribute('aria-valuenow', '70')
  })

  it('renders a pill rail on the muted surface', () => {
    render(<Progress value={70} aria-label="Course progress" data-testid="p" />)
    expect(screen.getByTestId('p')).toHaveClass('rounded-full', 'bg-muted')
  })

  it('is turned over, fill and all, where text reads from right to left', () => {
    render(<Progress value={70} aria-label="Course progress" data-testid="p" />)
    expect(screen.getByTestId('p')).toHaveClass('rtl:-scale-x-100')
  })

  it('fills from the left in proportion to the value', () => {
    render(<Progress value={70} aria-label="Course progress" data-testid="p" />)
    const fill = screen.getByTestId('p').firstElementChild as HTMLElement
    expect(fill).toHaveStyle({ transform: 'translateX(-30%)' })
  })
})
