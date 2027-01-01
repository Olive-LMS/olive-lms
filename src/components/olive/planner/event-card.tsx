import Link from 'next/link'
import { useFormatter, useTranslations } from 'next-intl'
import { Badge } from '@/components/ui/badge'
import type { PlannerEvent } from '@/server/queries/planner'

/**
 * Every event kind's pill colour, one audited `Badge` variant per kind —
 * never a raw token painted directly. The source design's own `.type-pill`
 * rule (`screens.css`) paints `.type-lecture` on `--accent-blue` (3.88:1
 * against white — under WCAG AA's 4.5:1 text floor) and `.type-lab` on
 * `--olive` (2.50:1) as literal backgrounds behind white pill text; both
 * fail as text. `Badge`'s `blue`/`green`/`red`/`yellow` variants are the
 * app's already contrast-audited replacements for exactly this pill shape —
 * see `docs/notes/planner-grades-notifications.md`.
 */
const KIND_BADGE_VARIANT: Record<PlannerEvent['kind'], 'blue' | 'green' | 'red' | 'yellow'> = {
  lecture: 'blue',
  lab: 'green',
  exam: 'red',
  'assignment-due': 'yellow',
}

/**
 * One scheduled event on the planner's hour grid, positioned entirely from
 * the geometry `PlannerEvent` already carries. `topPx`/`heightPx` come
 * straight from `layoutDayEvents` (`src/server/derive/day-layout.ts`); the
 * only arithmetic this component performs is turning `column`/`columnCount`
 * into the percentage split a collision group's shared width needs, counted
 * from the start of the line. The
 * design's own `.event` rule positions a single lane with a fixed
 * `left: 52px; right: 10px` relative to the whole day column — a different
 * job, done by whatever grid places this card, not reproduced here.
 *
 * The link's `aria-label` restates the same four facts the card already
 * paints as visible text (time, kind, title, course code) in reading order,
 * rather than leaving the accessible name to the browser's default
 * every-descendant computation: without it, a screen reader would announce
 * each pill's own visual styling context ambiguously and in DOM order rather
 * than the sentence a sighted reader gets at a glance.
 *
 * Radius is `rounded-md` (16px) for the design's `.event { border-radius:
 * var(--r-lg) }`, which is 16px on the design's own ladder — this app's
 * ladder is offset one step past `xs`, so the matching name here is `md`,
 * not `lg`. Padding (`px-3.5 py-2.5` = 14px/10px), the row's gap (`gap-2` =
 * 8px) and bottom margin (`mb-1.5` = 6px), and the course-code line's top
 * margin (`mt-1` = 4px) are each the design's own `.event`/`.row1`/`.org`
 * pixel values, not a sibling component's.
 */
export function PlannerEventCard({ event }: { event: PlannerEvent }) {
  const t = useTranslations('planner.event')
  const format = useFormatter()
  const { kind, title, courseCode, href, topPx, heightPx, column, columnCount } = event
  const startsAt = new Date(event.startsAt)
  const kindLabel = t(`kind.${kind}`)
  return (
    <Link
      href={href}
      aria-label={t('name', { startsAt, kind: kindLabel, title, course: courseCode })}
      className="absolute block overflow-hidden rounded-md bg-card px-3.5 py-2.5 shadow-card-lg transition-transform hover:-translate-y-px"
      style={{
        top: topPx,
        height: heightPx,
        insetInlineStart: `${(column / columnCount) * 100}%`,
        width: `${100 / columnCount}%`,
      }}
    >
      <div className="mb-1.5 flex items-center gap-2">
        <Badge variant="dark">{format.dateTime(startsAt, 'event')}</Badge>
        <Badge variant={KIND_BADGE_VARIANT[kind]}>{kindLabel}</Badge>
      </div>
      <div className="truncate text-[13px] font-bold leading-[1.3] text-foreground">{title}</div>
      <div className="mt-1 truncate text-[11px] text-muted-foreground-subtle">{courseCode}</div>
    </Link>
  )
}
