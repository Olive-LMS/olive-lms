import { describe, expect, it } from 'vitest'
import { REFERENCE_NOW } from '@/fixtures/now'
import { say } from '@/test/messages'
import { durationParts, formatClock, formatCueTime, timeSince, weekOfTerm } from './format'

/**
 * Runs `fn` with `process.env.TZ` set to `tz`, restoring the original value
 * whether `fn` returns or throws. Without the `finally`, a failed assertion
 * inside `fn` would skip the restore and leak the timezone into whatever
 * test vitest runs next — a failure that would land on an innocent test and
 * look unrelated to its real cause.
 *
 * When `TZ` was unset beforehand, the restore deletes it rather than
 * assigning `undefined` back: `process.env` coerces an assigned `undefined`
 * into the literal string `"undefined"`, which is not unset and is not a
 * timezone either — it would leave later tests running against whatever
 * Node falls back to for an unrecognized zone, not against the original
 * environment.
 */
function withTimezone(tz: string, fn: () => void): void {
  const original = process.env.TZ
  process.env.TZ = tz
  try {
    fn()
  } finally {
    if (original === undefined) delete process.env.TZ
    else process.env.TZ = original
  }
}

describe('formatClock', () => {
  it('formats a duration past an hour as h:mm:ss', () => {
    expect(formatClock(4680)).toBe('1:18:00')
  })

  it('formats a duration under an hour as m:ss', () => {
    expect(formatClock(1260)).toBe('21:00')
  })
})

describe('formatCueTime', () => {
  it('zero-pads minutes under an hour, unlike formatClock at the same input', () => {
    expect(formatCueTime(12)).toBe('00:12')
    expect(formatCueTime(75)).toBe('01:15')
    // The two functions diverge only below the hour mark: formatClock drops
    // the leading zero from minutes (built for a player's scrubber), while
    // formatCueTime keeps it (built for a column of stacked timestamps).
    expect(formatClock(12)).toBe('0:12')
    expect(formatCueTime(12)).not.toBe(formatClock(12))
  })

  it('pads seconds under a minute', () => {
    expect(formatCueTime(59)).toBe('00:59')
  })

  it('stays mm:ss one second below the hour boundary', () => {
    expect(formatCueTime(3599)).toBe('59:59')
  })

  it('switches to h:mm:ss at the hour boundary', () => {
    expect(formatCueTime(3600)).toBe('1:00:00')
  })

  it('keeps padded minutes and seconds past an hour', () => {
    expect(formatCueTime(4680)).toBe('1:18:00')
  })
})

/** As a reader sees them: what the function works out, put into words by the catalogue. */
const duration = (seconds: number) => say('common.duration', durationParts(seconds))
const ago = (iso: string, now: string, timeZone = 'UTC') =>
  say('common.ago', timeSince(iso, now, timeZone))

describe('a duration', () => {
  it('formats a minutes-only duration as "N min"', () => {
    expect(duration(2400)).toBe('40 min')
  })

  it('drops the minutes when the duration is an exact number of hours', () => {
    expect(duration(3600)).toBe('1 hr')
  })

  it('rounds to the nearest minute before splitting into hours and minutes', () => {
    // 5382s is 89.7 minutes, which rounds to 90 — 1hr 30, not 1hr 29.
    expect(duration(5382)).toBe('1 hr 30 mins')
  })

  it('uses the singular for one minute past the hour', () => {
    expect(duration(3660)).toBe('1 hr 1 min')
  })
})

describe('how long ago something was', () => {
  it('reads "Just now" under a minute old', () => {
    expect(ago('2026-05-20T09:59:30.000Z', REFERENCE_NOW)).toBe('Just now')
  })

  it('counts minutes under an hour old', () => {
    expect(ago('2026-05-20T09:55:00.000Z', REFERENCE_NOW)).toBe('5 mins ago')
  })

  it('uses the singular for one minute', () => {
    expect(ago('2026-05-20T09:59:00.000Z', REFERENCE_NOW)).toBe('1 min ago')
  })

  it('counts hours under a day old', () => {
    expect(ago('2026-05-20T08:00:00.000Z', REFERENCE_NOW)).toBe('2 hours ago')
  })

  it('uses the singular for one hour', () => {
    expect(ago('2026-05-20T09:00:00.000Z', REFERENCE_NOW)).toBe('1 hour ago')
  })

  it('reads "Yesterday" for the previous calendar day', () => {
    expect(ago('2026-05-19T09:00:00.000Z', REFERENCE_NOW)).toBe('Yesterday')
  })

  it('counts days for anything older than yesterday', () => {
    expect(ago('2026-05-17T10:00:00.000Z', REFERENCE_NOW)).toBe('3 days ago')
  })

  it('reads "Yesterday" the same in any timezone', () => {
    withTimezone('Pacific/Kiritimati', () => {
      expect(ago('2026-05-19T09:00:00.000Z', REFERENCE_NOW)).toBe('Yesterday')
    })
  })
})

describe('how long ago, by the institution’s calendar', () => {
  // 25 hours apart, late one evening and early the morning after the next.
  const [evening, morning] = ['2026-05-18T18:00:00.000Z', '2026-05-19T19:00:00.000Z']

  it('counts the midnights that passed there', () => {
    expect(ago(evening, morning, 'UTC')).toBe('Yesterday')
    expect(ago(evening, morning, 'Asia/Kathmandu')).toBe('2 days ago')
  })

  it('stays on the same day for all 25 hours of the day the clocks go back', () => {
    const justAfterMidnight = '2026-11-01T04:10:00.000Z'
    const now = '2026-11-02T04:15:00.000Z'
    expect(ago(justAfterMidnight, now, 'America/New_York')).toBe('24 hours ago')
    expect(ago(justAfterMidnight, now, 'UTC')).toBe('Yesterday')
  })

  it('counts a 23-hour day as a day', () => {
    // From half past eleven on Saturday night, over a Sunday an hour short.
    const [saturday, sunday] = ['2026-03-08T04:30:00.000Z', '2026-03-09T04:45:00.000Z']
    expect(ago(saturday, sunday, 'America/New_York')).toBe('2 days ago')
    expect(ago(saturday, '2026-03-09T03:45:00.000Z', 'America/New_York')).toBe('23 hours ago')
  })
})

describe('weekOfTerm', () => {
  it('counts weeks from the day the term starts', () => {
    expect(weekOfTerm('2026-04-06', '2026-05-20')).toEqual({ number: 7, firstDay: '2026-05-18' })
    expect(weekOfTerm('2026-04-06', '2026-04-12')).toEqual({ number: 1, firstDay: '2026-04-06' })
    expect(weekOfTerm('2026-04-06', '2026-04-13')).toEqual({ number: 2, firstDay: '2026-04-13' })
  })

  it('counts back from a term that has not started', () => {
    expect(weekOfTerm('2026-04-06', '2026-04-05')).toEqual({ number: 0, firstDay: '2026-03-30' })
  })

  it('crosses a year, and a day on which clocks change', () => {
    expect(weekOfTerm('2026-12-28', '2027-01-03')).toEqual({ number: 1, firstDay: '2026-12-28' })
    expect(weekOfTerm('2026-01-12', '2026-03-15')).toEqual({ number: 9, firstDay: '2026-03-09' })
  })
})
