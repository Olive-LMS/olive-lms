import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NotificationRow } from './notification-row'
import type { NotificationView } from '@/server/queries/notifications'

const row = (over: Partial<NotificationView> = {}): NotificationView => ({
  id: 'n1', kind: 'due', body: 'Assignment due in 2 hours', href: '/courses/crs_soc101',
  timeLabel: 'Just now', isUnread: true, ...over,
})

describe('NotificationRow', () => {
  it('is a link to where the notification points', () => {
    render(<NotificationRow row={row()} />)
    expect(screen.getByRole('link')).toHaveAttribute('href', '/courses/crs_soc101')
  })

  it('announces unread rather than only tinting them', () => {
    // The source design carries unread in a 6%-alpha wash, a 40%-alpha
    // hairline, and bold text. None of those reaches a screen reader, and the
    // first two are nowhere near the 3:1 non-text floor.
    render(<NotificationRow row={row({ isUnread: true })} />)
    expect(screen.getByRole('link')).toHaveAccessibleName(/unread/i)
  })

  it('says nothing about unread on a row that has been read', () => {
    render(<NotificationRow row={row({ isUnread: false })} />)
    expect(screen.getByRole('link')).not.toHaveAccessibleName(/unread/i)
  })

  it('hides the kind icon from assistive technology, since the body says it', () => {
    const { container } = render(<NotificationRow row={row()} />)
    expect(container.querySelector('[aria-hidden="true"] svg')).not.toBeNull()
  })

  it.each([
    ['due', 'bg-destructive'],
    ['lesson', 'bg-pill-blue'],
    ['grade', 'bg-primary'],
    ['message', 'bg-pill-yellow'],
  ] as const)('paints the %s circle with an audited fill', (kind, expected) => {
    const { container } = render(<NotificationRow row={row({ kind })} />)
    expect(container.querySelector(`.${CSS.escape(expected)}`)).not.toBeNull()
  })
})
