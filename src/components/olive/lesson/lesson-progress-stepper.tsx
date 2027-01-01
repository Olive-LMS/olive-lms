import { Fragment } from 'react'
import { useTranslations } from 'next-intl'
import { Icon } from '@/components/olive/icon'
import { LESSON_KIND_ICON } from '@/components/olive/lesson-kind-icon'
import { durationParts } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { StepperStep } from '@/server/queries/lesson'

/**
 * Every step is preceded by a rail, including the first — the design draws
 * one rail per step, not one per gap, so the track runs the full width of
 * the bar and the leading rail reads as the approach into step one rather
 * than the bar starting abruptly at an icon.
 *
 * A connecting rail is coloured by the step it leads *into*, not the one it
 * leaves: a rail into a `complete` step reads as fully travelled, and a
 * rail into `current` marks the boundary of progress. Both read the
 * design's own decorative fills-only tokens directly (`--olive` /
 * `--olive-mint`) — safe here because a rail carries no text and is
 * `aria-hidden`, the one situation those tokens are for.
 *
 * `upcoming` does not: the design's own literal fill for it, `--olive-pale`
 * (`#E6F5EE`), is not redefined under `.dark` — brand-fixed, the same as
 * every other `--olive-*` token — so rendering it unchanged on a dark
 * screen would paint a near-white bar, the brightest thing anywhere near it,
 * the exact failure this codebase's `--note-surface` token exists to avoid
 * one section over in this same file's theme.css entry. `--border` is used instead — a token whose whole
 * purpose is an unobtrusive, meaning-free hairline that already carries its
 * own correct `.dark` value, rather than a brand fill that assumes a light
 * surface behind it.
 */
const RAIL_FILL: Record<StepperStep['status'], string> = {
  complete: 'bg-olive',
  current: 'bg-olive-mint',
  upcoming: 'bg-border',
}

const STEP_TONE: Record<StepperStep['status'], string> = {
  complete: 'text-foreground',
  current: 'text-foreground',
  upcoming: 'text-muted-foreground-subtle',
}

/**
 * The pill above the video stage: how much of the unit is left to watch, and
 * one icon per lesson in it, the current one marked, each preceded by a
 * decorative rail. A step's accessible name is its title and its status, with
 * `status` spelled exactly as `StepperStep['status']` does (`complete` /
 * `current` / `upcoming`) — not a friendlier synonym — so the name a screen
 * reader announces can never drift from the value the query actually
 * computed.
 *
 * A unit holds as many lessons as its educator gives it, so the track wraps
 * onto another line where they do not all fit.
 */
export function LessonProgressStepper({
  steps,
  remainingSeconds,
}: {
  steps: readonly StepperStep[]
  remainingSeconds: number
}) {
  const common = useTranslations('common')
  const t = useTranslations('lesson.stepper')
  return (
    <div className="mt-4 flex flex-col gap-3 rounded-lg bg-card px-[18px] py-3 shadow-card-lg sm:flex-row sm:items-center sm:gap-3.5 sm:rounded-full sm:py-2.5">
      <div className="flex shrink-0 items-center gap-2.5 border-border sm:border-e sm:pe-3.5">
        <Icon name="clock" size={20} aria-hidden />
        <p className="text-xs font-bold leading-snug text-foreground">
          {t('remaining', { duration: common('duration', durationParts(remainingSeconds)) })}
        </p>
      </div>

      <ul role="list" className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-3 sm:gap-x-3.5">
        {steps.map((step) => (
          <Fragment key={step.id}>
            <li
              aria-hidden="true"
              className={cn('h-1 min-w-3 flex-1 rounded-full', RAIL_FILL[step.status])}
            />
            <li
              aria-current={step.status === 'current' ? 'step' : undefined}
              aria-label={t('step', { title: step.label, status: step.status })}
              className={cn(
                'relative grid size-6 shrink-0 place-items-center',
                STEP_TONE[step.status],
              )}
            >
              <Icon name={LESSON_KIND_ICON[step.kind]} size={16} aria-hidden />
              {step.status === 'current' && (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-2 size-[5px] rounded-full bg-olive"
                />
              )}
            </li>
          </Fragment>
        ))}
      </ul>
    </div>
  )
}
