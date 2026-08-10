import Link from 'next/link'
import { plannerHref } from '@/lib/routes'
import { cn } from '@/lib/utils'

/**
 * The design's four working chips, in render order — the source mock's own
 * leading "Filters" chip (opens a menu that doesn't exist) and trailing
 * "Assignments" chip (wired to nothing at all, no `onClick` even in the
 * mock) are both left out rather than reproduced non-functional: neither
 * corresponds to a kind `getPlanner`'s own `FILTERABLE` list recognises, and
 * this screen has no client state for either one to open or toggle.
 */
const FILTERS: readonly { label: string; kind: string }[] = [
  { label: 'All', kind: 'all' },
  { label: 'Lectures', kind: 'lecture' },
  { label: 'Labs', kind: 'lab' },
  { label: 'Exams', kind: 'exam' },
]

/**
 * The planner's kind filter, as a row of links rather than buttons: this
 * screen carries no client state, so "choosing" a filter is navigating to
 * the same URL with a different `kind`. Every chip carries the `view` and
 * `dateIso` it was given forward unchanged — dropping either from a chip's
 * own href would silently move the reader to another day or another view
 * the moment they touched a filter, which is a real bug a user hits, not a
 * hypothetical one.
 *
 * The active chip paints `bg-primary text-primary-foreground`, never the
 * raw brand green `--olive`: `theme.css`'s own comment on `--primary`
 * measures `--olive` at 2.50:1 against white text, under WCAG AA's 4.5:1
 * floor for normal-size text, which is exactly what this chip's label is.
 * `aria-current="true"` carries the same fact to assistive technology,
 * which reads nothing from the fill colour alone.
 */
export function PlannerFilters({
  dateIso,
  view,
  activeKind,
}: {
  dateIso: string
  view: 'day' | 'week'
  activeKind: string
}) {
  return (
    <nav aria-label="Filter events" className="mb-5 flex flex-wrap items-center gap-2">
      {FILTERS.map((filter) => {
        const isActive = filter.kind === activeKind
        return (
          <Link
            key={filter.kind}
            href={plannerHref({ view, date: dateIso, kind: filter.kind })}
            aria-current={isActive ? 'true' : undefined}
            className={cn(
              'rounded-full px-3.5 py-[7px] text-xs font-semibold leading-none',
              isActive
                ? 'bg-primary text-primary-foreground'
                : 'bg-card text-foreground shadow-[0_0_0_1px_var(--border)] hover:bg-muted',
            )}
          >
            {filter.label}
          </Link>
        )
      })}
    </nav>
  )
}
