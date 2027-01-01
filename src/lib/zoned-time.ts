import { Temporal } from 'temporal-polyfill'

/**
 * Turns an instant into the day on the institution's calendar, and back.
 *
 * An instant is stored and passed around as an ISO string in UTC. A day is a
 * bare `2026-03-05`, which belongs to no zone. Going from one to the other needs
 * to know where, so everything here that does takes `timeZone`, just as anything
 * that needs to know when takes `now`. `date-safety.test.ts` refuses any other
 * way of doing it. Writing a date out for somebody to read is next-intl's work:
 * see `src/i18n/formats.ts`.
 */

const at = (iso: string, timeZone: string) =>
  Temporal.Instant.from(iso).toZonedDateTimeISO(timeZone)

/** With milliseconds, as the database gives an instant back, so that two can be compared as text. */
const written = (moment: Temporal.ZonedDateTime) =>
  moment.toInstant().toString({ smallestUnit: 'millisecond' })

/** The day it is at `iso`. */
export const dayOf = (iso: string, timeZone: string): string =>
  at(iso, timeZone).toPlainDate().toString()

/** The moment a day begins. Not always midnight, which some zones skip when the clocks change. */
export const startOf = (day: string, timeZone: string): string =>
  written(Temporal.PlainDate.from(day).toZonedDateTime(timeZone))

/**
 * The last minute of a day, which is when work due on it is due.
 *
 * Counted back from the day after, because 23:59 comes twice on a day that ends
 * by putting the clocks back, and never on one that ends by putting them forward.
 */
export const endOf = (day: string, timeZone: string): string =>
  written(
    Temporal.PlainDate.from(day)
      .add({ days: 1 })
      .toZonedDateTime(timeZone)
      .subtract({ minutes: 1 }),
  )

/** The moment a clock reads `hour` on a day. */
export const hourOf = (day: string, hour: number, timeZone: string): string =>
  written(
    Temporal.PlainDate.from(day).toZonedDateTime({
      timeZone,
      plainTime: Temporal.PlainTime.from({ hour }),
    }),
  )

export const addDays = (day: string, days: number): string =>
  Temporal.PlainDate.from(day).add({ days }).toString()

export const daysBetween = (from: string, to: string): number =>
  Temporal.PlainDate.from(from).until(to).days

/** From 1 for Monday to 7 for Sunday. */
export const weekdayOf = (day: string): number => Temporal.PlainDate.from(day).dayOfWeek

/** The Monday of the week a day is in. */
export const mondayOf = (day: string): string => addDays(day, 1 - weekdayOf(day))

/**
 * Where a stored moment goes when a form is saved that shows only its day. A day
 * nobody changed leaves the moment alone, whatever time it was for.
 */
export const movedTo = (
  day: string,
  edge: typeof startOf | typeof endOf,
  stored: string | null | undefined,
  timeZone: string,
): string => (stored && dayOf(stored, timeZone) === day ? stored : edge(day, timeZone))
