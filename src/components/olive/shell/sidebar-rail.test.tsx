import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LEARNER_NAV } from './nav-config'
import { SidebarRail } from './sidebar-rail'

const mockPathname = vi.fn(() => '/dashboard')
vi.mock('next/navigation', () => ({ usePathname: () => mockPathname() }))

describe('SidebarRail', () => {
  it('labels itself as the primary navigation landmark', () => {
    render(<SidebarRail nav={LEARNER_NAV} />)
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument()
  })

  it('renders one link per destination', () => {
    render(<SidebarRail nav={LEARNER_NAV} />)
    expect(screen.getAllByRole('link')).toHaveLength(LEARNER_NAV.length + 1) // + the logo home link
  })

  it('shows the Olive logo inside the home link, named once', () => {
    render(<SidebarRail nav={LEARNER_NAV} />)
    const home = screen.getByRole('link', { name: 'Olive home' })
    expect(home).toHaveAttribute('href', '/dashboard')
    const logo = home.querySelector('img')
    expect(logo).toHaveAttribute('src', '/olive-logo.svg')
    expect(logo).toHaveAttribute('alt', '')
  })

  it('marks exactly one item as the current page', () => {
    render(<SidebarRail nav={LEARNER_NAV} />)
    const current = screen
      .getAllByRole('link')
      .filter((a) => a.getAttribute('aria-current') === 'page')
    expect(current).toHaveLength(1)
    expect(current[0]).toHaveAccessibleName('Dashboard')
  })

  it('follows the route into a nested page', () => {
    mockPathname.mockReturnValue('/courses/psy101/units/3')
    render(<SidebarRail nav={LEARNER_NAV} />)
    const current = screen
      .getAllByRole('link')
      .find((a) => a.getAttribute('aria-current') === 'page')
    expect(current).toHaveAccessibleName('Courses')
  })

  it('marks nothing current on a route no item claims', () => {
    mockPathname.mockReturnValue('/nowhere')
    render(<SidebarRail nav={LEARNER_NAV} />)
    expect(screen.queryByRole('link', { current: 'page' })).not.toBeInTheDocument()
  })

  it('never clips the tab that overhangs the rail', () => {
    // The active tab is a ::before extending 16px past the rail's right edge.
    // Any overflow-hidden on the rail or the nav stack silently erases it,
    // and nothing else in the suite would notice.
    mockPathname.mockReturnValue('/dashboard')
    const { container } = render(<SidebarRail nav={LEARNER_NAV} />)
    for (const el of container.querySelectorAll('aside, nav, a')) {
      expect(el.className).not.toMatch(/\boverflow-hidden\b/)
    }
  })
})
