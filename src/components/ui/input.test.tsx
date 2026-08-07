import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { Input } from './input'

describe('Input', () => {
  it('renders an accessible text field', () => {
    render(<Input aria-label="Search Olive" />)
    expect(screen.getByRole('textbox', { name: 'Search Olive' })).toBeInTheDocument()
  })

  it('takes the pill radius the design uses for every control', () => {
    render(<Input aria-label="Search Olive" />)
    expect(screen.getByRole('textbox')).toHaveClass('rounded-full')
  })

  it('draws its boundary with the 3:1 control border, not the decorative hairline', () => {
    // --border is a 1.27:1 hairline for separating surfaces. An input's edge
    // is the only thing making the control perceivable, so WCAG 1.4.11
    // applies and it must use --input-border.
    render(<Input aria-label="Search Olive" />)
    expect(screen.getByRole('textbox')).toHaveClass('border-input-border')
  })

  it('forwards ref and merges className', () => {
    const ref = createRef<HTMLInputElement>()
    render(<Input aria-label="Search Olive" ref={ref} className="w-40" />)
    expect(ref.current).toBeInstanceOf(HTMLInputElement)
    expect(ref.current).toHaveClass('w-40', 'rounded-full')
  })
})
