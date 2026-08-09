import Link from 'next/link'
import { Icon, type IconName } from '@/components/olive/icon'
import { cn } from '@/lib/utils'
import type { NotificationKind } from '@/fixtures/types'
import type { NotificationView } from '@/server/queries/notifications'

/**
 * The disc behind a notification's kind glyph, and the glyph itself.
 * `NotificationView`'s `kind` carries no colour or icon of its own —
 * `getNotifications` derives only the fact, never a rendering decision, the
 * same discipline `src/fixtures/notifications.ts`'s own comment lays out and
 * `LessonCard`'s `KIND_FILL` already follows for lesson kinds. Every fill
 * below is one of the four pairs this app has already audited for AA text
 * contrast: `--destructive`/`--destructive-foreground`,
 * `--pill-blue`/`--pill-blue-foreground`, `--primary`/`--primary-foreground`,
 * `--pill-yellow`/`--pill-yellow-foreground`. Raw `--olive` is not among
 * them — at 2.50:1 against white it fails behind a white glyph, which is
 * exactly the failure `--primary` (4.59:1) exists to avoid.
 */
const KIND_STYLE: Record<NotificationKind, { icon: IconName; circle: string; glyph: string }> = {
  due: { icon: 'doc', circle: 'bg-destructive', glyph: 'text-destructive-foreground' },
  lesson: { icon: 'video', circle: 'bg-pill-blue', glyph: 'text-pill-blue-foreground' },
  grade: { icon: 'check', circle: 'bg-primary', glyph: 'text-primary-foreground' },
  message: { icon: 'mail', circle: 'bg-pill-yellow', glyph: 'text-pill-yellow-foreground' },
}

/**
 * One row on the notifications screen: a link to wherever the notification
 * points, carrying a kind-coloured icon, the notification's body, a relative
 * time label, and a trailing chevron.
 *
 * The kind icon sits inside an `aria-hidden` circle: the body text already
 * says what happened ("...is due in 2 hours", "...replied in your..."), so
 * the glyph decorates a fact assistive technology already has in words, not
 * a second source of it.
 *
 * The source design carries "unread" in a 6%-alpha wash over the row, a
 * 40%-alpha ring, and bold body text. None of that reaches a screen reader,
 * and the wash and ring are nowhere near WCAG 1.4.11's 3:1 non-text floor to
 * begin with. An unread row therefore also opens with a visually-hidden
 * "Unread." span inside the link, so the fact lands in the row's accessible
 * name, not only its paint — `notification-row.test.tsx` fails "announces
 * unread rather than only tinting them" once that span is removed.
 *
 * Radius is matched by pixel value, not token name: the source design's row
 * is `var(--r-lg)` on its own ladder, 16px there — this app's `rounded-md`
 * (16px), not its own `rounded-lg`, which renders 20px.
 */
export function NotificationRow({ row }: { row: NotificationView }) {
  const style = KIND_STYLE[row.kind]

  return (
    <Link
      href={row.href}
      className={cn(
        'grid grid-cols-[36px_1fr_auto] items-center gap-3 rounded-md bg-card px-3.5 py-3',
        'shadow-[0_0_0_1px_var(--border)] transition-transform hover:-translate-y-px',
        row.isUnread && 'bg-primary/6 ring-1 ring-inset ring-primary/40',
      )}
    >
      <span aria-hidden="true" className={cn('grid size-9 place-items-center rounded-full', style.circle)}>
        <Icon name={style.icon} size={18} className={style.glyph} aria-hidden />
      </span>

      <span className="flex min-w-0 flex-col gap-0.5">
        {row.isUnread && <span className="sr-only">Unread. </span>}
        <span
          className={cn('text-xs leading-relaxed text-foreground', row.isUnread ? 'font-bold' : 'font-medium')}
        >
          {row.body}
        </span>
        <span className="text-[10px] font-semibold tracking-wide text-muted-foreground-subtle">
          {row.timeLabel}
        </span>
      </span>

      <Icon name="caret-right" size={16} className="text-muted-foreground-subtle" aria-hidden />
    </Link>
  )
}
