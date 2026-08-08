import { Fragment } from 'react'
import { Icon, type IconName } from '@/components/olive/icon'
import { formatDurationLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { LessonKind } from '@/fixtures/types'
import type { StepperStep } from '@/server/queries/lesson'

/** Every lesson kind this unit can contain maps to exactly one icon. */
const KIND_ICON: Record<LessonKind, IconName> = {
  video: 'video',
  reading: 'book',
  practice: 'puzzle',
  quiz: 'edit',
}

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
 * every other `--olive-*` token — and rendering it unchanged on a dark
 * screen was checked directly, not assumed: it painted as a near-white bar,
 * the brightest thing anywhere near it, the exact failure this codebase's
 * `--note-surface` token exists to avoid one section over in this same
 * file's theme.css entry. `--border` is used instead — a token whose whole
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
 * decorative rail. A step's accessible name is `${label}, ${status}` with
 * `status` spelled exactly as `StepperStep['status']` does (`complete` /
 * `current` / `upcoming`) — not a friendlier synonym — so the name a screen
 * reader announces can never drift from the value the query actually
 * computed.
 */
export function LessonProgressStepper({
  steps,
  remainingSeconds,
}: {
  steps: readonly StepperStep[]
  remainingSeconds: number
}) {
  return (
    <div className="mt-4 flex items-center gap-3.5 rounded-full bg-card px-[18px] py-2.5 shadow-card-lg">
      <div className="flex shrink-0 items-center gap-2.5 border-r border-border pr-3.5">
        <Icon name="clock" size={20} aria-hidden />
        <p className="text-xs font-bold leading-snug text-foreground">
          {formatDurationLabel(remainingSeconds)} left until the end
        </p>
      </div>

      <ul role="list" className="flex flex-1 items-center gap-3.5">
        {steps.map((step) => (
          <Fragment key={step.id}>
            <li aria-hidden="true" className={cn('h-1 flex-1 rounded-full', RAIL_FILL[step.status])} />
            <li
              aria-current={step.status === 'current' ? 'step' : undefined}
              aria-label={`${step.label}, ${step.status}`}
              className={cn('relative grid size-6 shrink-0 place-items-center', STEP_TONE[step.status])}
            >
              <Icon name={KIND_ICON[step.kind]} size={16} aria-hidden />
              {step.status === 'current' && (
                <span aria-hidden="true" className="absolute -bottom-2 size-[5px] rounded-full bg-olive" />
              )}
            </li>
          </Fragment>
        ))}
      </ul>
    </div>
  )
}
