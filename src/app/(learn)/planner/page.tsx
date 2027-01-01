import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { PlannerDayGrid } from '@/components/olive/planner/day-grid'
import { MiniCalendar } from '@/components/olive/planner/mini-calendar'
import { PlannerFilters } from '@/components/olive/planner/planner-filters'
import { PlannerWeekGrid } from '@/components/olive/planner/week-grid'
import { ClientMessages } from '@/i18n/client-messages'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { plannerHref } from '@/lib/routes'
import { cn } from '@/lib/utils'
import { getPlanner, normalizePlannerKind } from '@/server/queries/planner'
import { getInstitutionSettings } from '@/server/queries/institution'

/**
 * The design's own order — Week before Day — reproduced rather than
 * "corrected" to match `day` being the default view: nothing about the
 * mock explains the ordering, so there is no basis here for guessing it was
 * a mistake worth silently fixing.
 */
const VIEWS = ['week', 'day'] as const

/**
 * The planner screen: `getPlanner` (`src/server/queries/planner.ts`)
 * already resolved `searchParams` into a `view`/`date`, filtered the day or
 * week's events to `kind`, and built the calendar's own dot dates from the
 * *unfiltered* set — this page composes those into `PlannerDayGrid`/
 * `PlannerWeekGrid` beside `MiniCalendar`, with `PlannerFilters` and a
 * Day/Week toggle above them, and asserts nothing about the data itself.
 *
 * `activeKind` is not read off `PlannerView` — that type carries the
 * resolved `view` and `dateIso` but never needed to hand its own resolved
 * `kind` back out, having already consumed it to build the events on
 * screen. `normalizePlannerKind` (`src/server/queries/planner.ts`) is the
 * same rule `getPlanner` itself runs, exported so this page's "which chip
 * is active" answer can't drift from the one that actually built the grid.
 *
 * The design's right-rail event-details card ("Placeholder widget for event
 * details information" in the source) is not reproduced — see
 * `docs/notes/planner-grades-notifications.md`.
 */
export default async function PlannerPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; date?: string; kind?: string }>
}) {
  const user = await requireUser()
  const t = await getTranslations('planner')
  const params = await searchParams
  const { timeZone } = await getInstitutionSettings(user.orgId)
  const view = await getPlanner(user.id, requestNow(), timeZone, params)
  const activeKind = normalizePlannerKind(params.kind)

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{t('title')}</h1>
        <div className="inline-flex items-center rounded-full bg-card p-[3px] shadow-[0_0_0_1px_var(--border)]">
          {VIEWS.map((name) => {
            const isActive = name === view.view
            return (
              <Link
                key={name}
                href={plannerHref({ view: name, date: view.dateIso, kind: activeKind })}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'rounded-full px-[22px] py-[9px] text-xs font-semibold leading-none',
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t(`view.${name}`)}
              </Link>
            )
          })}
        </div>
      </div>

      <PlannerFilters dateIso={view.dateIso} view={view.view} activeKind={activeKind} />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_280px]">
        {view.view === 'day' ? <PlannerDayGrid view={view} /> : <PlannerWeekGrid view={view} />}
        <ClientMessages of={['calendar']}>
          <MiniCalendar dateIso={view.dateIso} eventDates={view.eventDates} />
        </ClientMessages>
      </div>
    </>
  )
}
