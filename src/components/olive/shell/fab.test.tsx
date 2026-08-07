import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Fab } from './fab'

describe('Fab', () => {
  it('is a named button', () => {
    render(<Fab />)
    expect(screen.getByRole('button', { name: 'Quick add' })).toBeInTheDocument()
  })

  it('sits clear of the mobile navigation bar', () => {
    // The bottom bar is 64px tall and fixed. A FAB at bottom-5 would sit on
    // top of it below 768px, covering a navigation target.
    render(<Fab />)
    expect(screen.getByRole('button', { name: 'Quick add' }).className).toMatch(
      /bottom-\[84px\].*md:bottom-5/,
    )
  })
})
