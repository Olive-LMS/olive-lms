import Link from 'next/link'
import { useTranslations } from 'next-intl'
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
 * a second source of it. It is deliberately the link's first child — nothing
 * else in this row wraps an `<svg>` in its own `aria-hidden` element — so a
 * test asking whether *this* icon is hidden can key off DOM position rather
 * than trusting the first `[aria-hidden="true"] svg` anywhere in the row to
 * be the right one.
 *
 * The source design carries "unread" in a 6%-alpha wash over the row, a
 * 40%-alpha ring, and bold body text. None of that reaches a screen reader,
 * so an unread row also carries a visually-hidden "Unread." span, first
 * inside the text column and so first in the link's accessible name — the
 * kind circle sits ahead of it in the DOM but is `aria-hidden`, and
 * contributes nothing to that name. The fact lands in what the row is
 * announced as rather than only in its paint; `notification-row.test.tsx`
 * fails "announces unread rather than only tinting them" once that span is
 * removed.
 *
 * The wash and the ring are two independent layers, not one stacked class
 * list, and that split is load-bearing rather than decorative. `cn()` is
 * `twMerge(clsx(...))`, and `bg-card` and `bg-primary/6` are both
 * background-colour utilities in the same tailwind-merge conflict group —
 * passing both stripped `bg-card` on every unread row, silently, with the
 * row falling back to whatever surface sat behind it (this page's
 * `bg-muted`) instead of its own. There is no Tailwind mechanism for two
 * background-colour utilities to coexist on one element; the wash therefore
 * renders on a *second* element instead, an `aria-hidden` overlay `span`
 * absolutely positioned at `inset-0` with `-z-10`, painted behind the row's
 * own always-present `bg-card` and its ordinary in-flow content. `-z-10`
 * alone is not enough to guarantee "behind" — a negative z-index only paints
 * behind content within the nearest ancestor that actually forms a stacking
 * context, the same fact `sidebar-rail.tsx`'s own overhanging tab documents
 * at length — so the link carries `relative isolate` itself, rather than
 * leaning on some ancestor's unrelated `position` or `transform` to happen
 * to form one, the way that overhang currently does.
 *
 * Radius is matched by pixel value, not token name: the source design's row
 * is `var(--r-lg)` on its own ladder, 16px there — this app's `rounded-md`
 * (16px), not its own `rounded-lg`, which renders 20px. Padding and gap are
 * matched the same way: the design's `.notif` is `padding: 12px 16px; gap:
 * 14px` — `py-3 px-4`, not `px-3.5`, and `gap-3.5`, not `gap-3`.
 *
 * The ring's alpha below is not the design's own 40% — at that value it
 * measures 1.72:1 (light theme) and 2.50:1 (dark) against `--card`, both
 * under WCAG 1.4.11's 3:1 floor for a non-text state indicator, and the ring
 * is this state's only colour-bearing one (the wash falls even further
 * short, and is kept only as reinforcement — see `theme.contrast.test.ts`'s
 * own comment on why it stays unaudited). The value actually painted below
 * is the lowest whole-percent alpha that clears 3:1 in both themes, rather
 * than an arbitrary pick — `theme.contrast.test.ts`'s own
 * composited-boundary check holds it to that floor. That
 * test reads the alpha out of the live `ring-primary/<n>` class below via
 * `paintedAlpha` rather than a second, restated copy of it — deliberately
 * not repeated as a number in this comment, so there is exactly one place
 * in this file a regex reading "the alpha this component paints" can land
 * on, and lowering that one class back towards 40 fails the suite instead
 * of leaving it quietly wrong.
 */
export function NotificationRow({ row }: { row: NotificationView }) {
  const common = useTranslations('common')
  const t = useTranslations('notifications')
  const style = KIND_STYLE[row.kind]

  return (
    <Link
      href={row.href}
      className={cn(
        'relative isolate grid grid-cols-[36px_1fr_auto] items-center gap-3.5 rounded-md bg-card px-4 py-3',
        'shadow-[0_0_0_1px_var(--border)] transition-transform hover:-translate-y-px',
        row.isUnread && 'ring-1 ring-inset ring-primary/75',
      )}
    >
      <span
        aria-hidden="true"
        className={cn('grid size-9 place-items-center rounded-full', style.circle)}
      >
        <Icon name={style.icon} size={18} className={style.glyph} aria-hidden />
      </span>

      <span className="flex min-w-0 flex-col gap-0.5">
        {row.isUnread && <span className="sr-only">{t('unread')} </span>}
        <span
          className={cn(
            'text-xs leading-relaxed text-foreground',
            row.isUnread ? 'font-bold' : 'font-medium',
          )}
        >
          {row.body}
        </span>
        <span className="text-[10px] font-semibold tracking-wide text-muted-foreground-subtle">
          {common('ago', row.ago)}
        </span>
      </span>

      <Icon name="caret-right" size={16} className="text-muted-foreground-subtle" aria-hidden />

      {row.isUnread && (
        <span aria-hidden="true" className="absolute inset-0 -z-10 rounded-md bg-primary/6" />
      )}
    </Link>
  )
}
