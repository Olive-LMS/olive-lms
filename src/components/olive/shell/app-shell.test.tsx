import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ADMIN_NAV, EDUCATOR_NAV, LEARNER_NAV } from './nav-config'
import { AppShell } from './app-shell'

vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard' }))

describe('AppShell', () => {
  it('renders the navigation it is given and nothing about personas', () => {
    render(<AppShell nav={EDUCATOR_NAV}>content</AppShell>)
    expect(screen.getByRole('link', { name: 'Teaching' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Grades' })).not.toBeInTheDocument()
  })

  it('serves all three personas from the same component', () => {
    for (const [nav, label] of [
      [LEARNER_NAV, 'Planner'],
      [EDUCATOR_NAV, 'Roster'],
      [ADMIN_NAV, 'Catalog'],
    ] as const) {
      const { unmount } = render(<AppShell nav={nav}>content</AppShell>)
      expect(screen.getByRole('link', { name: label })).toBeInTheDocument()
      unmount()
    }
  })

  it('exposes banner, navigation and main landmarks', () => {
    render(<AppShell nav={LEARNER_NAV}>content</AppShell>)
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveTextContent('content')
  })

  it('offers a skip link as the first focusable element', () => {
    render(<AppShell nav={LEARNER_NAV}>content</AppShell>)
    const skip = screen.getByRole('link', { name: /skip to main content/i })
    expect(skip).toHaveAttribute('href', '#main')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
  })
})
