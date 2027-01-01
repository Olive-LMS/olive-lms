import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Disclosure } from '@/components/olive/form/disclosure'
import { Icon } from '@/components/olive/icon'
import { LESSON_KIND_ICON } from '@/components/olive/lesson-kind-icon'
import { CourseStart } from '@/components/olive/illustrations/course-start'
import { CourseSummit } from '@/components/olive/illustrations/course-summit'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { JourneyUnit } from '@/server/queries/course-detail'

/**
 * Every row shares this geometry: a 44px node column and a 1fr label column
 * with an 18px gap between them, so the node's centre lands at a fixed 21px
 * from the row's leading edge — the line the dashed track is drawn along below.
 */
const ROW_GRID = 'grid grid-cols-[44px_minmax(0,1fr)] items-center gap-[18px]'

/**
 * Node fill per state. `done` and `available` both deviate from the source
 * design's literal `background: var(--olive)` / `color: var(--olive)`:
 * `--olive` (#51B688) is a fills-only brand token, 2.50:1 against white —
 * under both the 4.5:1 AA text floor and the 3:1 non-text floor a filled
 * check icon still has to clear, and under 4.5:1 for the numeral, which
 * stays visible to sighted low-vision readers even though it is
 * `aria-hidden`. `done` swaps to `--primary` (#178654, the same brand green
 * one step darker, 4.59:1 on white — the fill `Button`'s own `olive` variant
 * already reaches for). `available` swaps its numeral to `--primary-strong`
 * (#0F6B42, 6.56:1), the text-safe green `breadcrumbs.tsx` already
 * documents for exactly this reason.
 *
 * `current` does not reproduce the design's literal `#FFF7DC` pale fill:
 * `--accent-yellow` at 15% over `--card` composites to within a rounding
 * error of that hex in light mode, but `--card` is one of the tokens `.dark`
 * redefines (`#171A21`, not white), so the same utility would composite to a
 * dark, muddy yellow there, under `--accent-navy` text with no contrast to
 * speak of — a defect only visible by rendering both themes, not by
 * computing the light-mode ratio alone. `--pill-yellow` /
 * `--pill-yellow-foreground` is what this uses instead: the same solid fill `current`'s "In progress" pill and
 * the bottom cap already use, brand-fixed and unchanged under `.dark`
 * because the pair is self-contained rather than composited over a surface
 * that moves. No component in this codebase reaches for a `dark:` utility
 * variant anywhere — every one instead resolves automatically through
 * either a semantic token `.dark` redefines or a brand-fixed pair like this
 * one, and this stays inside that discipline rather than becoming the first
 * exception to it.
 */
const NODE_STYLE: Record<JourneyUnit['state'], string> = {
  done: 'border-primary bg-primary text-primary-foreground',
  current: 'border-pill-yellow bg-pill-yellow text-pill-yellow-foreground',
  available: 'border-olive-mint bg-card text-primary-strong',
  locked: 'border-border bg-card text-muted-foreground-subtle',
}

/**
 * The 44px circle at the start of a row. Its contents duplicate what the
 * row's own `aria-label` already says — a digit, a checkmark, or a lock —
 * so the whole node is `aria-hidden` rather than announced a second time.
 * The 4px ring, painted in the card's own colour, is what makes the dashed
 * track behind it read as passing *behind* the node instead of through it.
 */
function JourneyNode({ unit }: { unit: JourneyUnit }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative z-[2] grid size-11 shrink-0 place-items-center rounded-full border-2',
        'text-sm font-bold shadow-[0_0_0_4px_var(--card)]',
        NODE_STYLE[unit.state],
      )}
    >
      {unit.state === 'done' ? (
        <Icon name="check" size={16} strokeWidth={3} />
      ) : unit.state === 'locked' ? (
        <Icon name="lock" size={14} />
      ) : (
        unit.ordinal
      )}
    </span>
  )
}

/**
 * The card the design inserts directly beneath the unit a learner is
 * currently working through, or could start next, pointing at their next
 * incomplete lesson. `getCourseDetail` decides which unit that is, so
 * `CourseJourney` only has to ask whether the unit it was handed has one.
 *
 * The bold line is the lesson's kind (`detail.kind` — "Practice", "Video",
 * …), not its title: that is the design's own hierarchy — `.lbl` is the
 * card's bold primary line, `.desc` beneath it is muted — so putting the
 * lesson title in bold and demoting the kind to a pill would invert it. The
 * title and subtitle share the single muted line instead, dash-joined the same way the design's own `.desc`
 * text is. `padding-bottom: 12px` on `.journey .detail-row` (`pb-3` on the
 * wrapping row here) is load-bearing, not decorative: without it the card
 * sits flush against the following node instead of the gap the design
 * gives it.
 *
 * The design also shows an "Ungraded" pill beside the Start button here.
 * It is not reproduced: `JourneyUnit['detail']` carries no status field, and
 * inventing one would be presenting a fact `getCourseDetail` never derived.
 */
function UnitDetailCard({ detail }: { detail: NonNullable<JourneyUnit['detail']> }) {
  const t = useTranslations('course.journey')
  return (
    <div className={cn(ROW_GRID, 'pb-3')}>
      <div aria-hidden="true" />
      <div
        data-testid="unit-detail"
        className="flex items-center justify-between gap-3 rounded-md bg-muted px-4 py-3 shadow-[0_0_0_1px_var(--border)]"
      >
        <div className="min-w-0">
          <p className="truncate text-[13px] font-bold text-foreground">
            {t(`kind.${detail.kind}`)}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground-subtle">
            {[detail.label, detail.description].filter(Boolean).join(' — ')}
          </p>
        </div>
        <Button asChild variant="olive" size="sm" className="shrink-0">
          <Link href={detail.href}>
            {t('open')}
            <Icon name="caret-right" size={12} aria-hidden />
          </Link>
        </Button>
      </div>
    </div>
  )
}

/** Every lesson in an open unit, folded, so finished ones can be gone back to. */
function UnitLessons({ unit }: { unit: JourneyUnit }) {
  const t = useTranslations('course.journey')
  return (
    <div className={cn(ROW_GRID, 'pb-2')}>
      <div aria-hidden="true" />
      <Disclosure
        label={t('lessons', { count: unit.lessons.length })}
        about={t('lessonsIn', { unit: unit.title })}
      >
        <ol className="flex flex-col gap-2.5">
          {unit.lessons.map((lesson) => (
            <li key={lesson.id} className="flex items-center gap-2.5 text-sm">
              <Icon
                name={lesson.completed ? 'check-c' : LESSON_KIND_ICON[lesson.kind]}
                size={16}
                className="text-primary-strong"
                aria-hidden
              />
              <Link
                href={lesson.href}
                className="min-w-0 font-semibold underline-offset-2 hover:underline"
              >
                {lesson.title}
                {lesson.completed && <span className="sr-only">{t('completed')}</span>}
              </Link>
            </li>
          ))}
        </ol>
      </Disclosure>
    </div>
  )
}

/** The summit and start-flag markers that bookend the track. */
function JourneyCap({
  illustration,
  label,
  labelClassName,
  className,
}: {
  illustration: React.ReactNode
  label: string
  labelClassName: string
  className?: string
}) {
  return (
    <div className={cn(ROW_GRID, 'relative z-[2]', className)}>
      <div className="grid place-items-center">{illustration}</div>
      <span
        className={cn(
          // `.cap-label`'s padding is 5px 12px, not the 6px a Tailwind step
          // would give the vertical side — kept as an arbitrary value so it
          // lands on the design's literal number rather than the nearest one.
          'inline-flex w-max items-center rounded-full px-3 py-[5px] text-[11px] font-bold',
          labelClassName,
        )}
      >
        {label}
      </span>
    </div>
  )
}

/**
 * The course journey: a climbing track from a start flag at the bottom to a
 * summit at the top, one node per unit.
 *
 * Units render in reverse — unit one sits at the bottom, next to the start
 * flag, and the highest-ordinal unit sits at the top, next to the summit —
 * because the journey climbs. `courseId` names which course this track
 * belongs to (`data-course-id`), a hook the page composing several of these
 * would otherwise have no way to tell apart; every unit's own link already
 * carries its full course-scoped path from `getCourseDetail`; this component
 * never rebuilds one.
 */
export function CourseJourney({
  units,
  courseId,
}: {
  units: readonly JourneyUnit[]
  courseId: string
}) {
  const common = useTranslations('common')
  const t = useTranslations('course.journey')
  const climbing = units.slice().reverse()

  return (
    <div className="relative mt-3" data-course-id={courseId}>
      <div
        data-track
        aria-hidden="true"
        className="absolute start-[21px] top-3 bottom-3 z-0 border-s-2 border-dashed border-olive-mint"
      />

      <JourneyCap
        illustration={<CourseSummit size={48} />}
        label={t('end')}
        labelClassName="bg-primary text-primary-foreground"
        className="pb-1"
      />

      <ul role="list" className="relative">
        {climbing.map((unit) => (
          <li
            key={unit.id}
            aria-label={t('unit', {
              ordinal: unit.ordinal,
              title: unit.title,
              state: common(`unitState.${unit.state}`),
            })}
          >
            <div className={cn(ROW_GRID, 'py-2.5')}>
              <JourneyNode unit={unit} />
              <span
                className={cn(
                  'text-[15px] font-bold leading-[1.3]',
                  unit.state === 'locked' ? 'text-muted-foreground-subtle' : 'text-foreground',
                )}
              >
                {unit.title}
                {unit.state === 'current' && (
                  <Badge variant="yellow" className="ms-2.5 align-middle">
                    {common('unitState.current')}
                  </Badge>
                )}
              </span>
            </div>
            {unit.detail && <UnitDetailCard detail={unit.detail} />}
            {unit.lessons.length > 0 && <UnitLessons unit={unit} />}
          </li>
        ))}
      </ul>

      <JourneyCap
        illustration={<CourseStart size={50} />}
        label={t('start')}
        labelClassName="bg-pill-yellow text-pill-yellow-foreground"
        className="pt-1"
      />
    </div>
  )
}
