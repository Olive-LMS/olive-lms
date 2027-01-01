import { render, screen } from '@/test/render'
import { describe, expect, it } from 'vitest'
import { NotificationRow } from './notification-row'
import type { NotificationView } from '@/server/queries/notifications'

const row = (over: Partial<NotificationView> = {}): NotificationView => ({
  id: 'n1',
  kind: 'due',
  body: 'Assignment due in 2 hours',
  href: '/courses/crs_soc101',
  ago: { unit: 'now', count: 0 },
  isUnread: true,
  ...over,
})

describe('NotificationRow', () => {
  it('is a link to where the notification points', () => {
    render(<NotificationRow row={row()} />)
    expect(screen.getByRole('link')).toHaveAttribute('href', '/courses/crs_soc101')
  })

  it('says how long ago it was', () => {
    render(<NotificationRow row={row({ ago: { unit: 'minute', count: 5 } })} />)
    expect(screen.getByText('5 mins ago')).toBeInTheDocument()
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
    // Scoped to the link's first child, not any `[aria-hidden="true"] svg`
    // anywhere in the row: that broader selector is satisfied by *any*
    // hidden icon, kind circle or not, and stays green even if aria-hidden
    // moves onto the trailing chevron instead of the kind icon it names.
    render(<NotificationRow row={row()} />)
    const kindIcon = screen.getByRole('link').firstElementChild
    expect(kindIcon).toHaveAttribute('aria-hidden', 'true')
    expect(kindIcon?.querySelector('svg')).not.toBeNull()
  })

  it('stays opaque on its own card surface even when unread', () => {
    // cn() is twMerge(clsx(...)): bg-card and a second background-colour
    // utility land in the same tailwind-merge conflict group, and the later
    // class silently wins, so an unread row could lose bg-card entirely this
    // way and fall back to whatever surface sat behind it on the page.
    render(<NotificationRow row={row({ isUnread: true })} />)
    const classes = screen.getByRole('link').className.split(' ')
    expect(classes).toContain('bg-card')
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
