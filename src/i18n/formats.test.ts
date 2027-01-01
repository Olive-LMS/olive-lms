import { createFormatter, createTranslator } from 'next-intl'
import { describe, expect, it } from 'vitest'
import { formats } from './formats'
import messages from './messages/en'

/** Some locales put a narrow space before PM, or thin ones around a dash. */
const plain = (text: string) => text.replace(/\s/g, ' ')

const writer = (timeZone: string, locale = 'en') => createFormatter({ locale, timeZone, formats })
const write = (
  iso: string,
  format: keyof typeof formats.dateTime,
  ...[timeZone, locale]: Parameters<typeof writer>
) => plain(writer(timeZone, locale).dateTime(new Date(iso), format))

describe('a deadline', () => {
  it.each([
    ['UTC', 'Wed, May 20, 11:59 PM UTC'],
    ['Asia/Dubai', 'Thu, May 21, 3:59 AM GMT+4'],
    ['Asia/Kathmandu', 'Thu, May 21, 5:44 AM GMT+5:45'],
    ['America/St_Johns', 'Wed, May 20, 9:29 PM GMT-2:30'],
  ])('in %s, is %s', (timeZone, written) => {
    expect(write('2026-05-20T23:59:00.000Z', 'deadline', timeZone)).toBe(written)
  })

  it('tells the two half past ones of one night apart', () => {
    const at = (iso: string) => write(iso, 'deadline', 'America/New_York')
    expect(at('2026-11-01T05:30:00.000Z')).toBe('Sun, Nov 1, 1:30 AM EDT')
    expect(at('2026-11-01T06:30:00.000Z')).toBe('Sun, Nov 1, 1:30 AM EST')
  })

  it('is written the same way inside a sentence', () => {
    const t = createTranslator({ locale: 'en', timeZone: 'Asia/Dubai', messages, formats })
    const date = new Date('2026-03-05T19:59:00.000Z')
    expect(plain(t('course.due', { date }))).toBe('Due Thu, Mar 5, 11:59 PM GMT+4')
  })
})

describe('a date', () => {
  it('follows the institution’s locale', () => {
    const at = '2026-12-31T18:15:00.000Z'
    expect(write(at, 'day', 'Asia/Kathmandu', 'en')).toBe('Friday, Jan 1, 2027')
    expect(write(at, 'day', 'Asia/Kathmandu', 'en-GB')).toBe('Friday, 1 Jan 2027')
    expect(write(at, 'event', 'America/St_Johns', 'en')).toBe('Dec 31, 2:45 PM')
    expect(write(at, 'event', 'America/St_Johns', 'en-GB')).toBe('31 Dec, 14:45')
  })

  it('names the month twice only for a week that runs into another', () => {
    const week = (start: string, end: string) =>
      plain(writer('Asia/Dubai').dateTimeRange(new Date(start), new Date(end), 'week'))
    expect(week('2026-05-17T20:00:00.000Z', '2026-05-23T20:00:00.000Z')).toBe('May 18 – 24')
    expect(week('2026-05-24T20:00:00.000Z', '2026-05-31T20:00:00.000Z')).toBe('May 25 – Jun 1')
  })
})
