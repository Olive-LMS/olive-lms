'use client'

import * as React from 'react'
import { DayFlag, DayPicker, SelectionState, UI, type DayProps } from 'react-day-picker'
import { useDirection } from './direction'

/**
 * Modifier keys react-day-picker resolves and styles on its own — never a
 * caller's own modifier name. `CalendarDay` below turns every *other*
 * truthy modifier into a `data-<name>` attribute, so this set is what keeps
 * a caller's `hasEvent` from colliding with, say, `data-today`, which
 * DayPicker already writes onto the same cell through its own dedicated
 * prop.
 */
const INTERNAL_MODIFIER_KEYS: ReadonlySet<string> = new Set<string>([
  DayFlag.disabled,
  DayFlag.hidden,
  DayFlag.outside,
  DayFlag.focused,
  DayFlag.today,
  SelectionState.selected,
  SelectionState.range_start,
  SelectionState.range_middle,
  SelectionState.range_end,
])

/** `hasEvent` -> `has-event`. */
function toKebabCase(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
}

/**
 * react-day-picker (10.x) never renders a caller's custom `modifiers` into
 * the DOM by itself — it only folds them into the day cell's class list, so
 * a modifier the caller set leaves no trace anything can name. This writes a
 * `data-<modifier>` attribute for every non-internal modifier true on a
 * given day, matching the `data-slot` convention every other primitive in
 * this directory already exposes.
 *
 * That is a name for the day, not the thing that paints it. `MiniCalendar`
 * dots its event days through `modifiersClassNames`, DayPicker's own API for
 * exactly that, and this attribute is what lets a test say "this is the day
 * carrying an event" — a stylesheet could select on it too, though none
 * does. The two being independent is why `mini-calendar.test.tsx` asserts
 * the dot's class as well as the attribute: a day could carry one without
 * the other.
 */
function CalendarDay({ day: _day, modifiers, ...props }: DayProps) {
  const dotAttributes: Record<string, true> = {}
  for (const [name, active] of Object.entries(modifiers)) {
    if (active && !INTERNAL_MODIFIER_KEYS.has(name)) {
      dotAttributes[`data-${toKebabCase(name)}`] = true
    }
  }
  return <td {...props} {...dotAttributes} />
}
CalendarDay.displayName = 'CalendarDay'

/**
 * A month calendar, themed to Olive's tokens rather than DayPicker's own
 * defaults.
 *
 * `timeZone` defaults to `utc` because every date this app hands a calendar
 * is an instant at UTC midnight — `2026-05-01` means the first of May, not
 * an instant whose calendar day depends on who is reading it. DayPicker's
 * own default `DateLib` resolves a day's year/month/date through the
 * runtime's local accessors, so at any negative UTC offset the instant for
 * 1 May reads as 30 April: the caption renders the previous month, and
 * `today` and every caller modifier land a day early. Passing `utc` gives
 * DayPicker a `TZDate`-backed `DateLib` that reads those same fields in UTC,
 * matching the `getUTC*` discipline the rest of this codebase's date
 * arithmetic follows. A caller that genuinely wants local-zone rendering can
 * still pass its own `timeZone`.
 */
export function Calendar({
  classNames,
  components,
  showOutsideDays = true,
  weekStartsOn = 1,
  timeZone = 'utc',
  ...props
}: React.ComponentProps<typeof DayPicker>) {
  const dir = useDirection()
  return (
    <DayPicker
      dir={dir}
      data-slot="calendar"
      showOutsideDays={showOutsideDays}
      weekStartsOn={weekStartsOn}
      timeZone={timeZone}
      classNames={{
        [UI.Weekday]: 'text-muted-foreground-subtle text-[10px] font-bold',
        [UI.Day]: 'text-xs rounded-xs',
        [DayFlag.outside]: 'text-muted-foreground-subtle',
        [DayFlag.today]: 'bg-pill-blue text-pill-blue-foreground',
        ...classNames,
      }}
      components={{ Day: CalendarDay, ...components }}
      {...props}
    />
  )
}
Calendar.displayName = 'Calendar'
