import type { Formats } from 'next-intl'

/**
 * How a date is written, by what it is for. The order of the parts, the names
 * and a twelve- or twenty-four-hour clock are the institution's locale's, and the
 * day and the hour are its time zone's: next-intl is given both for each request.
 *
 * In a message, `{date, date, deadline}`. In code, `format.dateTime(date, 'deadline')`.
 */
export const formats = {
  dateTime: {
    /** `Wed, May 20, 11:59 PM GMT+4`. Names the zone, as the reader's clock can be on another day. */
    deadline: {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    },
    /** `May 18, 7:00 PM` */
    event: { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' },
    /** `Wednesday, May 20, 2026` */
    day: { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' },
    /** `May 18 – 24`, for the first and last day of a week. */
    week: { month: 'short', day: 'numeric' },
    weekday: { weekday: 'short' },
    dayOfMonth: { day: 'numeric' },
    /** `8 AM` */
    hour: { hour: 'numeric' },
    /** `3:45 PM` */
    time: { hour: 'numeric', minute: '2-digit' },
  },
} as const satisfies Formats
