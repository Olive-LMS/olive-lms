import { and, asc, count, desc, eq, isNull } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { notifications } from '@/db/schema'
import type { NotificationKind } from '@/fixtures/types'
import { timeSince, type Ago } from '@/lib/format'

export type NotificationView = {
  id: string
  kind: NotificationKind
  body: string
  href: string
  ago: Ago
  isUnread: boolean
}

export type NotificationsView = {
  rows: NotificationView[]
  unreadCount: number
}

/** The most a page shows. Older rows stay in the table. */
const PAGE_SIZE = 100

/** How many notifications someone has not opened, across all of them rather than one page. */
export async function countUnread(userId: string): Promise<number> {
  const rows = await getDb()
    .select({ unread: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
  return rows[0]!.unread
}

/**
 * A learner's notifications, newest first, with unread derived rather than
 * stored.
 */
export async function getNotifications(
  userId: string,
  now: string,
  timeZone: string,
): Promise<NotificationsView> {
  const [mine, unreadCount] = await Promise.all([
    getDb()
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.occurredAt), asc(notifications.id))
      .limit(PAGE_SIZE),
    countUnread(userId),
  ])

  return {
    rows: mine.map((n) => ({
      id: n.id,
      kind: n.kind,
      body: n.body,
      href: n.href,
      ago: timeSince(n.occurredAt, now, timeZone),
      isUnread: n.readAt === null,
    })),
    unreadCount,
  }
}
