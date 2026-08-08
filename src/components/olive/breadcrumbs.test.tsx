import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Breadcrumbs } from './breadcrumbs'

const items = [{ label: 'My course list', href: '/courses' }, { label: 'Psychology 101' }]

describe('Breadcrumbs', () => {
  it('renders a nav landmark with an accessible name', () => {
    render(<Breadcrumbs items={items} />)
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument()
  })

  it('renders a link for a crumb with an href and plain text for one without', () => {
    render(<Breadcrumbs items={items} />)
    expect(screen.getByRole('link', { name: 'My course list' })).toHaveAttribute('href', '/courses')
    expect(screen.queryByRole('link', { name: 'Psychology 101' })).not.toBeInTheDocument()
    expect(screen.getByText('Psychology 101')).toBeInTheDocument()
  })

  it('marks the last crumb as the current page', () => {
    render(<Breadcrumbs items={items} />)
    expect(screen.getByText('Psychology 101')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'My course list' })).not.toHaveAttribute('aria-current')
  })

  it('hides separators from the accessibility tree', () => {
    const { container } = render(<Breadcrumbs items={items} />)
    const seps = container.querySelectorAll('[data-sep]')
    expect(seps.length).toBe(items.length - 1)
    for (const sep of seps) {
      expect(sep).toHaveAttribute('aria-hidden', 'true')
    }
  })
})
