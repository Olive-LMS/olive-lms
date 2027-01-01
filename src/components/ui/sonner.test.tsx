import { describe, it, expect } from 'vitest'
import { render, screen } from '@/test/render'
import { DirectionProvider } from './direction'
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

  it.each([
    ['ltr', 'right'],
    ['rtl', 'left'],
  ] as const)('shows them at the end of the line: %s, at the %s', async (dir, side) => {
    render(
      <DirectionProvider dir={dir}>
        <Toaster />
      </DirectionProvider>,
    )
    toast(`Saved, ${dir}`)
    const shown = (await screen.findByText(`Saved, ${dir}`)).closest('[data-sonner-toaster]')
    expect(shown).toHaveAttribute('data-x-position', side)
    expect(shown).toHaveAttribute('dir', dir)
  })

  it('renders its toasts in a live region', async () => {
    render(<Toaster />)
    toast('Saved')
    await screen.findByText('Saved')
    expect(document.querySelector('[aria-live]')).not.toBeNull()
  })
})
