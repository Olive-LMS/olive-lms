import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Toaster, toast } from './sonner'

describe('sonner wrapper', () => {
  it('announces a toast politely once raised', async () => {
    // Call sites import both from here, never from `sonner` directly, so the
    // provider can be swapped without touching them. Asserting the rendered
    // message rather than `typeof toast === 'function'` is what makes this a
    // test: the re-export could be the wrong symbol and still be a function.
    render(<Toaster />)
    toast('Quick add — pick a lesson, note or message')
    expect(
      await screen.findByText('Quick add — pick a lesson, note or message'),
    ).toBeInTheDocument()
  })

  it('renders its toasts in a live region', async () => {
    render(<Toaster />)
    toast('Saved')
    await screen.findByText('Saved')
    expect(document.querySelector('[aria-live]')).not.toBeNull()
  })
})
