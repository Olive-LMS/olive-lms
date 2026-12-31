import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { workspacesFor, type Role } from '@/lib/roles'
import { signOut } from '@/server/auth/actions'
import { AppHeader } from './app-header'

vi.mock('@/server/auth/actions', () => ({ signOut: vi.fn() }))

function renderHeader({ role = 'learner', unread = 0 }: { role?: Role; unread?: number } = {}) {
  return render(<AppHeader initials="DL" workspaces={workspacesFor(role)} unread={unread} />)
}

describe('AppHeader', () => {
  it('is a banner landmark containing a labelled search', () => {
    renderHeader()
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Search Olive' })).toBeInTheDocument()
  })

  it('says how many notifications are unread in the link’s own name', () => {
    // A red dot means nothing announced on its own, so the count goes in the
    // name and the dot is hidden from assistive technology.
    const { container } = renderHeader({ unread: 3 })
    expect(screen.getByRole('link', { name: 'Notifications, 3 unread' })).toHaveAttribute(
      'href',
      '/notifications',
    )
    expect(container.querySelector('[data-unread]')).toHaveAttribute('aria-hidden', 'true')
  })

  it('shows no dot when everything has been read', () => {
    const { container } = renderHeader({ unread: 0 })
    expect(screen.getByRole('link', { name: 'Notifications' })).toBeInTheDocument()
    expect(container.querySelector('[data-unread]')).toBeNull()
  })

  it('offers the areas a role can open, and nothing to someone with one', async () => {
    const user = userEvent.setup()
    const { unmount } = renderHeader({ role: 'educator' })
    await user.click(screen.getByRole('button', { name: /account/i }))
    expect(await screen.findByRole('menuitem', { name: 'Teaching' })).toHaveAttribute(
      'href',
      '/teaching',
    )
    expect(screen.queryByRole('menuitem', { name: 'Administration' })).toBeNull()
    unmount()

    renderHeader({ role: 'learner' })
    await user.click(screen.getByRole('button', { name: /account/i }))
    await screen.findByRole('menuitem', { name: 'Profile' })
    expect(screen.queryByRole('menuitem', { name: 'Learning' })).toBeNull()
  })

  it('signs out from the account menu', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.click(screen.getByRole('button', { name: /account/i }))
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }))
    expect(signOut).toHaveBeenCalledOnce()
  })

  it('opens an account menu whose items link to the destinations the rail does not show', async () => {
    // Below md, MobileNav drops Settings to stay within its 5-item limit —
    // this menu is the only remaining path to it, and to Profile, on a
    // phone. A menuitem with a label but no href is not a path anywhere, so
    // this asserts the resolved route, not just the accessible name.
    const user = userEvent.setup()
    renderHeader()
    await user.click(screen.getByRole('button', { name: /account/i }))
    expect(await screen.findByRole('menuitem', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/settings',
    )
    expect(screen.getByRole('menuitem', { name: 'Profile' })).toHaveAttribute('href', '/profile')
  })

  it('collapses the search field into a compact trigger below md', () => {
    // The desktop field and the compact trigger must swap at the same
    // breakpoint the rail and MobileNav do, or the header would show both
    // (or neither) below 768px.
    renderHeader()
    expect(screen.getByRole('search').className).toMatch(/\bhidden\b/)
    expect(screen.getByRole('search').className).toMatch(/\bmd:flex\b/)
    expect(screen.getByRole('button', { name: 'Search' }).className).toMatch(/\bmd:hidden\b/)
  })

  it('draws both search fields with the 3:1 control border, not an invisible one', async () => {
    // The source design's search field is a borderless filled pill —
    // border-transparent over bg-muted. bg-muted against the header's
    // bg-card composites to ~1.06:1, under WCAG 1.4.11's 3:1 for the edge
    // of an interactive control, so both Inputs keep bg-muted but take
    // Input's own border-input-border instead. See docs/notes/shell.md.
    const user = userEvent.setup()
    renderHeader()
    expect(screen.getByRole('searchbox', { name: 'Search Olive' })).toHaveClass(
      'border-input-border',
    )

    await user.click(screen.getByRole('button', { name: 'Search' }))
    const sheetSearch = (await screen.findAllByRole('searchbox', { name: 'Search Olive' })).at(-1)
    expect(sheetSearch).toHaveClass('border-input-border')
  })
})
