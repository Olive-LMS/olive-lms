import Link from 'next/link'
import { useFormatter, useTranslations } from 'next-intl'
import { Icon } from '@/components/olive/icon'
import { LESSON_KIND_ICON } from '@/components/olive/lesson-kind-icon'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { durationParts } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { DashboardLesson } from '@/server/queries/dashboard'

/**
 * The disc behind a lesson kind's glyph. A lesson kind has no fixed colour in
 * the source design — the mock data assigns `icon`/`color` per lesson by
 * hand, not by `kind`, so there is nothing there to reproduce exactly. This
 * mapping reuses the already contrast-audited pill fills (`pill-blue`,
 * `pill-yellow`, `primary`, `destructive`) rather than inventing new colours,
 * so every combination is already guaranteed AA, independent of this file.
 *
 * The glyph itself is not here. It comes from `LESSON_KIND_ICON`, which the
 * lesson screen's stepper reads too — a second, independently maintained map
 * here could assign `reading` a different glyph than the stepper's `book` or
 * `quiz` a different one than its `edit`, with neither file's own tests able
 * to see the mismatch, showing a learner two different glyphs for the same
 * kind across two screens. The fill stays local because only this card
 * paints one.
 */
const KIND_FILL: Record<DashboardLesson['kind'], string> = {
  video: 'bg-pill-blue text-pill-blue-foreground',
  reading: 'bg-pill-yellow text-pill-yellow-foreground',
  practice: 'bg-primary text-primary-foreground',
  quiz: 'bg-destructive text-destructive-foreground',
}

/**
 * A scheduled lesson on the weekly dashboard.
 *
 * `variant="receded"` is the de-emphasised form the design's `.lesson-card
 * .dim` reaches for with `opacity: .7` over `#ECEDF1`. That combination
 * puts the card's title at 3.08:1 against normal text's 4.5:1 floor —
 * measured, not assumed, the same way every other contrast substitution in
 * this codebase is. `receded` keeps a grey surface (`bg-muted`, `#F6F8FA` —
 * `#ECEDF1` itself has no token) and drops the transparency entirely:
 * `--muted-foreground` on `bg-muted` measures 6.61:1. The card recedes
 * because the surface changes, never because anything is see-through — no
 * element in this variant carries an `opacity-` utility, which
 * `lesson-card.test.tsx` asserts by walking the whole rendered tree, not
 * just this component's own top-level element.
 *
 * Both variants round to `rounded-md`, matched by pixel value rather than by
 * token name: `.lesson-card`'s radius is `var(--r-lg)` in the source design's
 * scale, which is 16px there, and 16px is what this app's own ladder calls
 * `rounded-md`. The two ladders are offset by a step past `xs`, so carrying
 * the name across renders 20px — visibly rounder than the design's card and
 * indistinguishable from the `Card` surface it sits inside.
 */
export function LessonCard({
  lesson,
  variant = 'default',
}: {
  lesson: DashboardLesson
  variant?: 'default' | 'receded'
}) {
  const common = useTranslations('common')
  const t = useTranslations('dashboard.lesson')
  const format = useFormatter()
  const status = t(`status.${lesson.status}`)
  const accessibleName = t('name', { ordinal: lesson.ordinal, title: lesson.title, status })

  if (variant === 'receded') {
    return (
      <Link
        href={lesson.href}
        aria-label={accessibleName}
        className="flex items-center gap-2.5 rounded-md bg-muted px-3.5 py-2.5 transition-transform hover:-translate-y-px"
      >
        <Badge variant="dark" className="shrink-0">
          {t('number', { ordinal: lesson.ordinal })}
        </Badge>
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-muted-foreground">
          {lesson.title}
        </span>
      </Link>
    )
  }

  const showStatus = lesson.status === 'in-progress' || lesson.status === 'available'

  return (
    <Link
      href={lesson.href}
      aria-label={accessibleName}
      className="relative block rounded-md bg-card px-3.5 py-3 shadow-[0_0_0_1px_var(--border)] transition-transform hover:-translate-y-px"
    >
      {lesson.progress > 0 && (
        <Progress
          value={lesson.progress}
          aria-label={t('progress', { progress: lesson.progress / 100 })}
          className="mb-2.5 h-[3px]"
        />
      )}
      <div className="mb-2 flex items-center justify-between gap-1.5">
        <Badge variant="dark">{t('number', { ordinal: lesson.ordinal })}</Badge>
        <div className="flex items-center gap-2">
          {showStatus && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted-foreground-subtle">
              <Icon name="info" size={11} aria-hidden />
              {status}
            </span>
          )}
          <span
            className={cn(
              'grid size-6 shrink-0 place-items-center rounded-full',
              KIND_FILL[lesson.kind],
            )}
          >
            <Icon name={LESSON_KIND_ICON[lesson.kind]} size={12} aria-hidden />
          </span>
        </div>
      </div>
      <p className="mb-3 text-[13px] font-bold leading-snug text-foreground">{lesson.title}</p>
      <div className="flex items-center justify-between text-xs font-semibold text-primary-strong">
        <span className="flex items-center gap-1.5">
          <Icon name="flag" size={12} strokeWidth={2} aria-hidden />
          {format.dateTime(new Date(lesson.startsAt), 'event')}
        </span>
        <span className="flex items-center gap-1.5">
          <Icon name="clock" size={12} strokeWidth={2} aria-hidden />
          {common('duration', durationParts(lesson.durationSeconds))}
        </span>
      </div>
    </Link>
  )
}
