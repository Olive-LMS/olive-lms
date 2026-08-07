import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Skeleton } from './skeleton'

describe('Skeleton', () => {
  it('is hidden from assistive technology, being pure visual placeholder', () => {
    render(<Skeleton data-testid="s" />)
    expect(screen.getByTestId('s')).toHaveAttribute('aria-hidden', 'true')
  })

  it('pulses on the muted surface', () => {
    render(<Skeleton data-testid="s" />)
    expect(screen.getByTestId('s')).toHaveClass('animate-pulse', 'bg-muted')
  })

  it('merges className so callers set their own dimensions', () => {
    render(<Skeleton data-testid="s" className="h-4 w-32" />)
    expect(screen.getByTestId('s')).toHaveClass('h-4', 'w-32', 'animate-pulse')
  })
})
