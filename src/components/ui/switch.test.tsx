import { describe, it, expect } from 'vitest'
import { render, screen } from '@/test/render'
import { createRef } from 'react'
import { Switch } from './switch'

describe('Switch', () => {
  it('renders an accessible switch', () => {
    render(<Switch aria-label="Weekly digest" />)
    expect(screen.getByRole('switch', { name: 'Weekly digest' })).toBeInTheDocument()
  })

  it('reports its state to assistive technology', () => {
    render(<Switch aria-label="Weekly digest" defaultChecked />)
    expect(screen.getByRole('switch')).toBeChecked()
  })

  it('fills its unchecked track with the 3:1 control token', () => {
    // Upstream shadcn uses --input as a *fill* here, not a border. Our --input
    // aliases --input-border, so the track is a mid-grey rather than a pale
    // hairline — deliberate, since a track needs 3:1 to be perceivable.
    render(<Switch aria-label="Weekly digest" />)
    expect(screen.getByRole('switch')).toHaveClass('data-[state=unchecked]:bg-input')
  })

  it('moves its thumb to the other side where text reads from right to left', () => {
    render(<Switch aria-label="Weekly digest" defaultChecked />)
    expect(screen.getByRole('switch').firstElementChild).toHaveClass(
      'data-[state=checked]:translate-x-5',
      'rtl:data-[state=checked]:-translate-x-5',
    )
  })

  it('forwards ref and merges className', () => {
    const ref = createRef<HTMLButtonElement>()
    render(<Switch aria-label="Weekly digest" ref={ref} className="ms-2" />)
    expect(ref.current).toBeInstanceOf(HTMLButtonElement)
    expect(ref.current).toHaveClass('ms-2')
  })
})
