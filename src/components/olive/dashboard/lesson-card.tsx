import Link from 'next/link'
import { Icon, type IconName } from '@/components/olive/icon'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import type { DashboardLesson } from '@/server/queries/dashboard'

const STATUS_LABEL: Record<DashboardLesson['status'], string> = {
  complete: 'Complete',
  'in-progress': 'In progress',
  available: 'Available',
}

/**
 * A lesson kind has no fixed icon or colour in the source design — the
 * mock data assigns `icon`/`color` per lesson by hand, not by `kind`, so
 * there is nothing there to reproduce exactly. This mapping reuses the
 * already contrast-audited pill fills (`pill-blue`, `pill-yellow`,
 * `primary`, `destructive`) rather than inventing new colours, so every
 * combination is guaranteed AA before this file exists.
 */
const KIND_STYLE: Record<DashboardLesson['kind'], { icon: IconName; className: string }> = {
  video: { icon: 'video', className: 'bg-pill-blue text-pill-blue-foreground' },
  reading: { icon: 'doc', className: 'bg-pill-yellow text-pill-yellow-foreground' },
  practice: { icon: 'puzzle', className: 'bg-primary text-primary-foreground' },
  quiz: { icon: 'list', className: 'bg-destructive text-destructive-foreground' },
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
 * element in this variant carries an `opacity-` utility, proved directly in
 * `lesson-card.test.tsx` by walking the whole rendered tree, not just this
 * component's own top-level element.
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
  const accessibleName = `Lesson ${lesson.ordinal}, ${lesson.title}, ${STATUS_LABEL[lesson.status]}`

  if (variant === 'receded') {
    return (
      <Link
        href={lesson.href}
        aria-label={accessibleName}
        className="flex items-center gap-2.5 rounded-md bg-muted px-3.5 py-2.5 transition-transform hover:-translate-y-px"
      >
        <Badge variant="dark" className="shrink-0">
          Lesson {lesson.ordinal}
        </Badge>
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-muted-foreground">
          {lesson.title}
        </span>
      </Link>
    )
  }

  const kind = KIND_STYLE[lesson.kind]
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
          aria-label={`Lesson ${lesson.progress}% complete`}
          className="mb-2.5 h-[3px]"
        />
      )}
      <div className="mb-2 flex items-center justify-between gap-1.5">
        <Badge variant="dark">Lesson {lesson.ordinal}</Badge>
        <div className="flex items-center gap-2">
          {showStatus && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted-foreground-subtle">
              <Icon name="info" size={11} aria-hidden />
              {STATUS_LABEL[lesson.status]}
            </span>
          )}
          <span className={cn('grid size-6 shrink-0 place-items-center rounded-full', kind.className)}>
            <Icon name={kind.icon} size={12} aria-hidden />
          </span>
        </div>
      </div>
      <p className="mb-3 text-[13px] font-bold leading-snug text-foreground">{lesson.title}</p>
      <div className="flex items-center justify-between text-xs font-semibold text-primary-strong">
        <span className="flex items-center gap-1.5">
          <Icon name="flag" size={12} strokeWidth={2} aria-hidden />
          {lesson.scheduledLabel}
        </span>
        <span className="flex items-center gap-1.5">
          <Icon name="clock" size={12} strokeWidth={2} aria-hidden />
          {lesson.durationLabel}
        </span>
      </div>
    </Link>
  )
}
