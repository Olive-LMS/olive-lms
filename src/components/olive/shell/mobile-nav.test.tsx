import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LEARNER_NAV, MOBILE_NAV_LIMIT } from './nav-config'
import { MobileNav } from './mobile-nav'

vi.mock('next/navigation', () => ({ usePathname: () => '/courses' }))

describe('MobileNav', () => {
  it('is a labelled navigation landmark distinct from the rail', () => {
    render(<MobileNav nav={LEARNER_NAV} />)
    expect(screen.getByRole('navigation', { name: 'Primary, compact' })).toBeInTheDocument()
  })

  it('shows at most five destinations', () => {
    render(<MobileNav nav={LEARNER_NAV} />)
    expect(screen.getAllByRole('link')).toHaveLength(MOBILE_NAV_LIMIT)
  })

  it('marks the current destination', () => {
    render(<MobileNav nav={LEARNER_NAV} />)
    expect(screen.getByRole('link', { current: 'page' })).toHaveAccessibleName('Courses')
  })

  it('is hidden at the breakpoint where the rail appears', () => {
    // Both must never be visible at once — two navigation landmarks with the
    // same destinations is a screen-reader trap.
    render(<MobileNav nav={LEARNER_NAV} />)
    expect(screen.getByRole('navigation', { name: 'Primary, compact' }).className).toMatch(
      /\bmd:hidden\b/,
    )
  })

  it('offers the theme toggle alongside the destinations', () => {
    render(<MobileNav nav={LEARNER_NAV} />)
    expect(screen.getByRole('button', { name: 'Dark mode' })).toBeInTheDocument()
  })
})
