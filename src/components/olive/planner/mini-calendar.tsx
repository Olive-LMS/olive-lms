'use client'

import {
  labelGridcell,
  UI,
  type DateLib,
  type DateLibOptions,
  type Modifiers,
} from 'react-day-picker'
import { Calendar } from '@/components/ui/calendar'

/**
 * A bare `YYYY-MM-DD` string, parsed at UTC midnight — the same
 * construction `calendar.test.tsx` already exercises for `Calendar`'s own
 * `month`/`modifiers` props (`new Date(Date.UTC(2026, 4, 20))`), not a
 * fresh convention invented here. `Calendar` (`react-day-picker`) resolves
 * a day's own year/month/date with its default, locally-timezoned `DateLib`
 * rather than the `getUTC*` discipline the rest of this codebase's date
 * arithmetic follows (`date-safety.test.ts`'s own scanner does not reach
 * `src/components/`, which is why that gap is `Calendar`'s to close, not
 * this file's) — this stays a plain `Date.UTC` construction, matching the
 * one usage this app already exercises in tests, rather than a second,
 * untested date-handling path.
 */
function dateFromIso(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}

/**
 * The dot `.mini-cal td.has-event::after` paints is decorative and
 * colour-only — invisible to a screen reader on its own. `labelGridcell` is
 * `react-day-picker`'s own default text for a day cell's `aria-label` when
 * the calendar is not interactive (this one has no `mode`, so it never is);
 * this wraps it rather than replacing it, so a day keeps its ordinary
 * "Wednesday, May 20th, 2026" label and only gains the extra fact when
 * `hasEvent` is actually set.
 */
function labelWithEvent(
  date: Date,
  modifiers?: Modifiers,
  options?: DateLibOptions,
  dateLib?: DateLib,
): string {
  const base = labelGridcell(date, modifiers, options, dateLib)
  return modifiers?.hasEvent ? `${base}, has an event scheduled` : base
}

/**
 * The dot itself: `.mini-cal td.has-event::after` verbatim (`content: "";
 * position: absolute; left: 50%; transform: translateX(-50%); bottom: 2px;
 * width: 4px; height: 4px; border-radius: 50%; background: var(--olive)`),
 * as a Tailwind pseudo-element utility on the day cell — the same
 * `after:content-['']` idiom `sidebar-rail.tsx`'s own overhanging tab
 * already uses, not a fresh one. `relative` lives on this same string
 * rather than on every day cell (via `Calendar`'s own `classNames[UI.Day]`,
 * which this file never touches): `react-day-picker`'s own
 * `modifiersClassNames` *adds* to a cell's class list rather than replacing
 * it — `getClassNamesForModifiers` always keeps `classNames[UI.Day]` as its
 * first entry and only pushes a modifier's own class alongside it — so a
 * day without an event never carries `relative` at all, and nothing here
 * has to restate `Calendar`'s own base day classes to avoid clobbering
 * them.
 *
 * `--olive` is reserved for "fills, rails, and accents that carry no text"
 * (`theme.css`'s own comment on `--primary`) — unlike the planner's kind
 * pills or the filter chips' active fill, this 4px circle carries no text
 * of its own, so it stays outside the AA-text-contrast concern `--primary`
 * exists to satisfy, and reproduces the design's own colour rather than
 * substituting one.
 */
const HAS_EVENT_CLASS =
  'relative after:absolute after:bottom-0.5 after:left-1/2 after:h-1 after:w-1 ' +
  'after:-translate-x-1/2 after:rounded-full after:bg-olive after:content-[""]'

/**
 * The planner's right-rail month calendar: `Calendar`
 * (`src/components/ui/calendar.tsx`), given the month `dateIso` falls in,
 * the day itself marked with the same audited `--pill-blue` pair `Calendar`
 * already uses for "today" (`Calendar` has no separate "selected day"
 * concept of its own — the design's `.today` and `.selected` rules paint
 * identically, so reusing `today` for "the day this screen is currently
 * showing" reproduces that shared treatment rather than inventing a second
 * one), and every date in `eventDates` dotted.
 *
 * No month navigation: the design's own header carries prev/next buttons,
 * but this screen has no client state for them to update, the same reason
 * the filter chips are links rather than buttons — a button that changes
 * nothing on click is worse than one that isn't there, which is why
 * `hideNavigation` is passed rather than left to render inert controls. See
 * `docs/notes/planner-grades-notifications.md` for this deviation in full.
 *
 * `'use client'` above is load-bearing, not habit: `labels.labelGridcell`
 * below is a function value, and a function cannot cross the server/client
 * boundary as a prop — `PlannerPage`, which renders this without its own
 * `'use client'`, would otherwise try to serialise `labelWithEvent` on its
 * way down to `Calendar` and fail at request time with "Functions cannot be
 * passed directly to Client Components". `vitest`'s `jsdom` environment
 * renders straight to React with no server/client split at all, so nothing
 * in this file's own test suite can see this failure — only rendering the
 * page through an actual server surfaces it, which is why a component test
 * suite alone is not enough to guarantee this route works.
 */
export function MiniCalendar({ dateIso, eventDates }: { dateIso: string; eventDates: string[] }) {
  const viewedDate = dateFromIso(dateIso)
  const month = new Date(Date.UTC(viewedDate.getUTCFullYear(), viewedDate.getUTCMonth(), 1))
  const hasEvent = eventDates.map(dateFromIso)

  return (
    <div className="rounded-lg bg-card px-[18px] py-4 shadow-card-lg" data-slot="mini-calendar">
      <Calendar
        month={month}
        today={viewedDate}
        hideNavigation
        modifiers={{ hasEvent }}
        modifiersClassNames={{ hasEvent: HAS_EVENT_CLASS }}
        labels={{ labelGridcell: labelWithEvent }}
        classNames={{ [UI.CaptionLabel]: 'text-[13px] font-bold text-foreground' }}
      />
    </div>
  )
}
