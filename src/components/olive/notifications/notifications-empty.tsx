import { CourseSummit } from '@/components/olive/illustrations/course-summit'

/**
 * The notifications screen's empty state. `getNotifications`'s `rows` holds
 * every notification the learner has, read or unread — only `unreadCount`
 * filters by read state — so an empty `rows` means the learner has no
 * notification record at all, not merely that every one has been read.
 *
 * The source design's own empty state carries a "Show recent" button that
 * toggles its mock data into a fake non-empty list. That is not a state
 * `getNotifications` can produce — there is no "recent" to show once the
 * real rows are already the ones on screen — so the button is not
 * reproduced; there is nowhere for it to lead.
 */
export function NotificationsEmpty() {
  return (
    <div className="flex flex-col items-center gap-4 rounded-md bg-card px-6 py-14 text-center shadow-[0_0_0_1px_var(--border)]">
      <CourseSummit size={140} />
      <div className="flex flex-col gap-1">
        <p className="text-base font-extrabold tracking-tight text-foreground">{"You're all caught up!"}</p>
        <p className="text-sm text-muted-foreground">New notifications will show up here as they happen.</p>
      </div>
    </div>
  )
}
