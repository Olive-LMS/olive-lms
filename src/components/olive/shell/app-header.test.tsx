import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppHeader } from './app-header'

describe('AppHeader', () => {
  it('is a banner landmark containing a labelled search', () => {
    render(<AppHeader />)
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Search Olive' })).toBeInTheDocument()
  })

  it('names its icon buttons for screen readers, including their counts', () => {
    // The design shows a bare "25" badge and a red dot. Neither means
    // anything announced on its own, so the count goes in the button's name
    // and the visual badge is hidden.
    render(<AppHeader />)
    expect(
      screen.getByRole('button', { name: 'Messages, 25 unread' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Notifications, unread items' }),
    ).toBeInTheDocument()
  })

  it('opens an account menu whose items link to the destinations the rail does not show', async () => {
    // Below md, MobileNav drops Settings to stay within its 5-item limit —
    // this menu is the only remaining path to it, and to Profile, on a
    // phone. A menuitem with a label but no href is not a path anywhere, so
    // this asserts the resolved route, not just the accessible name.
    const user = userEvent.setup()
    render(<AppHeader />)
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
    render(<AppHeader />)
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
    render(<AppHeader />)
    expect(screen.getByRole('searchbox', { name: 'Search Olive' })).toHaveClass(
      'border-input-border',
    )

    await user.click(screen.getByRole('button', { name: 'Search' }))
    const sheetSearch = (await screen.findAllByRole('searchbox', { name: 'Search Olive' })).at(-1)
    expect(sheetSearch).toHaveClass('border-input-border')
  })
})
