import { useTranslations } from 'next-intl'
import { CourseSummit } from '@/components/olive/illustrations/course-summit'

/**
 * The notifications screen's empty state. `getNotifications`'s `rows` holds
 * every notification the learner has, read or unread — only `unreadCount`
 * filters by read state — so an empty `rows` means the learner has no
 * notification record at all, not merely that every one has been read.
 *
 * This reproduces the design's generic `.card` rule, not `.notif`'s — it is
 * a standalone card on the page, not a row in a list of them. `.card`'s
 * radius is `var(--r-xl)` in the design's own token scale, which this app's
 * re-derived ladder names `rounded-lg` (both resolve to 20px; `rounded-xl`
 * here would be 24px, one ladder step too far), the same translation
 * `RightRailCard` and `VideoStage` already make for the same design rule.
 * It takes `.card`'s `shadow-card-lg` for the same reason — `NotificationRow`
 * uses the plain single-pixel hairline (`.notif`'s own shadow) because it is
 * genuinely reproducing a different rule.
 *
 * The source design's own empty state carries a "Show recent" button that
 * toggles its mock data into a fake non-empty list. That is not a state
 * `getNotifications` can produce — there is no "recent" to show once the
 * real rows are already the ones on screen — so the button is not
 * reproduced; there is nowhere for it to lead.
 */
export function NotificationsEmpty() {
  const t = useTranslations('notifications.empty')
  return (
    <div className="flex flex-col items-center gap-4 rounded-lg bg-card px-6 py-14 text-center shadow-card-lg">
      <CourseSummit size={140} />
      <div className="flex flex-col gap-1">
        <p className="text-base font-extrabold tracking-tight text-foreground">{t('title')}</p>
        <p className="text-sm text-muted-foreground">{t('body')}</p>
      </div>
    </div>
  )
}
