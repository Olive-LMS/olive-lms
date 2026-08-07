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

  it('opens an account menu holding the destinations the rail does not show', async () => {
    const user = userEvent.setup()
    render(<AppHeader />)
    await user.click(screen.getByRole('button', { name: /account/i }))
    expect(await screen.findByRole('menuitem', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Profile' })).toBeInTheDocument()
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
})
