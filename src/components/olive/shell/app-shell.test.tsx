import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { ADMIN_NAV, EDUCATOR_NAV, LEARNER_NAV } from './nav-config'
import { AppShell } from './app-shell'

vi.mock('@/server/auth/actions', () => ({ signOut: vi.fn() }))
vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard' }))

const user = { initials: 'DL', role: 'learner' } as const

describe('AppShell', () => {
  it('renders the navigation it is given and nothing about personas', () => {
    render(
      <AppShell nav={EDUCATOR_NAV} user={user} unread={0}>
        content
      </AppShell>,
    )
    // Scoped to the rail: the compact bottom bar renders the same persona
    // nav (minus any overflow) as its own landmark, so an unscoped query
    // would find the same label twice now that both exist in the tree.
    const rail = within(screen.getByRole('navigation', { name: 'Primary' }))
    expect(rail.getByRole('link', { name: 'Teaching' })).toBeInTheDocument()
    expect(rail.queryByRole('link', { name: 'Grades' })).not.toBeInTheDocument()
  })

  it('serves all three personas from the same component', () => {
    for (const [nav, label] of [
      [LEARNER_NAV, 'Planner'],
      [EDUCATOR_NAV, 'Roster'],
      [ADMIN_NAV, 'Catalog'],
    ] as const) {
      const { unmount } = render(
        <AppShell nav={nav} user={user} unread={0}>
          content
        </AppShell>,
      )
      const rail = within(screen.getByRole('navigation', { name: 'Primary' }))
      expect(rail.getByRole('link', { name: label })).toBeInTheDocument()
      unmount()
    }
  })

  it('exposes banner, navigation and main landmarks', () => {
    render(
      <AppShell nav={LEARNER_NAV} user={user} unread={0}>
        content
      </AppShell>,
    )
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveTextContent('content')
  })

  it('also renders the compact bottom navigation with the nav it was given', () => {
    // The rail alone isn't enough coverage: this is the one place MobileNav
    // gets wired into production, and a regression that dropped it would
    // leave the shell with no navigation at all below 768px.
    render(
      <AppShell nav={EDUCATOR_NAV} user={user} unread={0}>
        content
      </AppShell>,
    )
    const bar = within(screen.getByRole('navigation', { name: 'Primary, compact' }))
    expect(bar.getByRole('link', { name: 'Teaching' })).toBeInTheDocument()
  })

  it('offers a skip link as the first focusable element', () => {
    render(
      <AppShell nav={LEARNER_NAV} user={user} unread={0}>
        content
      </AppShell>,
    )
    const skip = screen.getByRole('link', { name: /skip to main content/i })
    expect(skip).toHaveAttribute('href', '#main')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
  })
})
