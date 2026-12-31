import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Button } from './button'

describe('Button', () => {
  it('renders its label', () => {
    render(<Button>Continue</Button>)
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument()
  })

  it('is pill-shaped, matching the handoff', () => {
    render(<Button>Continue</Button>)
    expect(screen.getByRole('button')).toHaveClass('rounded-full')
  })

  it('uses the olive brand colour for the olive variant', () => {
    render(<Button variant="olive">Start</Button>)
    expect(screen.getByRole('button')).toHaveClass('bg-primary')
  })

  it('uses mint for the mint variant', () => {
    render(<Button variant="mint">More lessons</Button>)
    expect(screen.getByRole('button')).toHaveClass('bg-secondary')
  })

  it('gives the neutral variants a perceivable boundary', () => {
    // Neither `default` nor `outline` has a fill that separates it from the
    // surface behind it — on a Card, `default`'s bg-card was 1.00:1 — so the
    // border is the whole affordance. --input-border is the token checked to
    // clear WCAG 1.4.11's 3:1; --border is a decorative hairline and is not.
    for (const variant of ['default', 'outline'] as const) {
      const { unmount } = render(<Button variant={variant}>Go</Button>)
      const button = screen.getByRole('button')
      expect(button, variant).toHaveClass('border')
      expect(button, variant).toHaveClass('border-input-border')
      unmount()
    }
  })

  it('keeps the transparent variant legible on every surface', () => {
    // --primary is 4.31:1 as text on --muted, and this variant has no fill
    // of its own to keep it off one.
    render(<Button variant="ghost">Delete</Button>)
    expect(screen.getByRole('button')).toHaveClass('text-primary-strong')
    expect(screen.getByRole('button')).not.toHaveClass('text-primary')
  })

  it('applies the small size', () => {
    render(<Button size="sm">Go</Button>)
    expect(screen.getByRole('button')).toHaveClass('text-[11px]')
  })

  it('merges a caller-supplied className without dropping variant classes', () => {
    render(
      <Button variant="olive" className="w-full">
        Go
      </Button>,
    )
    const button = screen.getByRole('button')
    expect(button).toHaveClass('w-full')
    expect(button).toHaveClass('bg-primary')
  })

  it('renders as a child element when asChild is set', () => {
    render(
      <Button asChild>
        {/* A plain anchor, not `next/link` — this is testing `asChild`'s
            forwarding, not navigation, and `/courses/[course]` existing as a
            real route now makes `@next/next/no-html-link-for-pages` treat
            any `/courses/...` href as one to flag, including this fixture's. */}
        <a href="/example">Courses</a>
      </Button>,
    )
    expect(screen.getByRole('link', { name: 'Courses' })).toHaveClass('rounded-full')
  })
})
