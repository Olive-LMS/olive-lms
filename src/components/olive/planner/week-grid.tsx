import { useFormatter, useTranslations } from 'next-intl'
import { Card } from '@/components/ui/card'
import type { PlannerView } from '@/server/queries/planner'
import { PlannerEventCard } from './event-card'
import { NowLine } from './now-line'

/**
 * The Monday-to-Friday grid: `60px repeat(5, 1fr)` (`screens-more.jsx`'s own
 * `WeekView`), an hour gutter at the start of the line and five day columns beside it.
 *
 * The mock's own `WeekView` lays out one grid *row* per hour and drops each
 * event into whichever single `(day, hour)` cell it starts in — a toy
 * version that only ever had one hand-authored event per cell to place.
 * `PlannerWeekDay.events` is not that: `getPlanner` runs every weekday
 * through the same `layoutDayEvents` the day view uses, on the same
 * `DAY_WINDOW`, so each day's events already carry continuous
 * `topPx`/`heightPx`/`column`/`columnCount` — the exact geometry
 * `PlannerDayGrid` places, not a per-hour bucket. Reproducing the mock's
 * per-cell markup literally would have nowhere to put that geometry, and
 * would silently drop a second event landing in the same cell as a first.
 * Each day column is instead built the same way `PlannerDayGrid` builds its
 * one: a `position: relative` box, `gridHeightPx` tall, holding its events
 * absolutely positioned by the geometry they already carry. See
 * `docs/notes/planner-grades-notifications.md` for the deviation this
 * documents in full.
 *
 * Two rows of six grid children, in DOM order, are what let the hour gutter
 * and the five day columns share one set of column tracks: a blank corner,
 * five day headers, the hour gutter's own box, then five day-event boxes.
 * `gap-2` (8px) is the mock's own `gap: 8` on `WeekView`'s grid.
 *
 * A day column's events are direct children of that column's own box, not
 * wrapped in a further inset lane the way `PlannerDayGrid`'s are: the day
 * view needs that inset because its hour labels share a column with its
 * events (`.event`'s `left: 52px` clears `.hour`'s own 44px-wide label).
 * Here the hour gutter is a whole grid track to itself, so a day column's
 * full width is already clear of any label, and `PlannerEventCard`'s
 * `insetInlineStart`/`width` percentages can divide 100% of it directly.
 *
 * `data-week-day-header` and `data-week-day-events`, both keyed on the
 * day's own `dateIso`, are what let a reader — or a test — confirm a given
 * day's label, date, and events actually belong to each other rather than
 * merely all being present somewhere on the page: a component that paired
 * the wrong day's events with the wrong header (or placed every day's
 * events in the same column) would still pass an assertion that only checks
 * each fact exists, so the pairing needs its own hook to check against.
 */
export function PlannerWeekGrid({ view }: { view: PlannerView }) {
  const t = useTranslations('planner')
  const format = useFormatter()
  const { week, hours, weekDays, nowLine, gridHeightPx } = view
  const isEmpty = weekDays.every((day) => day.events.length === 0)

  return (
    <Card>
      <h2 className="mb-4 text-[10px] font-bold uppercase tracking-[1.8px] text-muted-foreground">
        {t('weekOf', { start: new Date(week.start), end: new Date(week.end) })}
      </h2>
      {isEmpty ? (
        <p className="py-16 text-center text-sm text-muted-foreground">{t('emptyWeek')}</p>
      ) : (
        <div className="grid gap-2" style={{ gridTemplateColumns: '60px repeat(5, 1fr)' }}>
          <div />
          {weekDays.map((day) => (
            <div
              key={day.dateIso}
              data-week-day-header={day.dateIso}
              className="py-2.5 text-center"
            >
              <div className="text-sm font-bold text-foreground">
                {format.dateTime(new Date(day.startsAt), 'weekday')}
              </div>
              <div className="mt-1 text-[22px] font-bold text-foreground">
                {format.dateTime(new Date(day.startsAt), 'dayOfMonth')}
              </div>
            </div>
          ))}
          <div className="relative" style={{ height: gridHeightPx }}>
            {hours.map((hour) => (
              <div
                key={hour.at}
                className="absolute text-end text-[11px] font-bold text-accent-blue-strong"
                style={{ top: hour.topPx + 4, insetInlineEnd: 8 }}
              >
                {format.dateTime(new Date(hour.at), 'hour')}
              </div>
            ))}
          </div>
          {weekDays.map((day) => (
            <div
              key={day.dateIso}
              data-week-day-events={day.dateIso}
              className="relative rounded-md bg-muted"
              style={{ height: gridHeightPx }}
            >
              {day.events.map((event) => (
                <PlannerEventCard key={event.id} event={event} />
              ))}
              {nowLine && day.dateIso === view.dateIso && (
                <NowLine topPx={nowLine.topPx} at={nowLine.at} />
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
