import { notifications } from '@/fixtures/notifications'
import type { NotificationKind } from '@/fixtures/types'
import { formatRelative } from '@/lib/format'

export type NotificationView = {
  id: string
  kind: NotificationKind
  body: string
  href: string
  timeLabel: string
  isUnread: boolean
}

export type NotificationsView = {
  rows: NotificationView[]
  unreadCount: number
}

/**
 * A learner's notifications, newest first, with unread derived rather than
 * stored.
 *
 * Async even though every fixture read inside it is synchronous, for the same
 * reason `getDashboard` is: the body is the seam a real database call
 * replaces later, and only a promise-returning signature lets that
 * replacement happen without changing whatever calls this.
 */
export async function getNotifications(userId: string, now: string): Promise<NotificationsView> {
  // `filter` already returns a fresh array, so sorting it in place cannot
  // reorder the fixture module's own export.
  const mine = notifications
    .filter((n) => n.userId === userId)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))

  return {
    rows: mine.map((n) => ({
      id: n.id,
      kind: n.kind,
      body: n.body,
      href: n.href,
      timeLabel: formatRelative(n.occurredAt, now),
      isUnread: n.readAt === null,
    })),
    unreadCount: mine.filter((n) => n.readAt === null).length,
  }
}
