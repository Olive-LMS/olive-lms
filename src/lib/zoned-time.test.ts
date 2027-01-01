import { describe, expect, it } from 'vitest'
import {
  addDays,
  dayOf,
  daysBetween,
  endOf,
  hourOf,
  mondayOf,
  movedTo,
  startOf,
} from './zoned-time'

const clock = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { timeZone, timeStyle: 'short' })

describe('dayOf', () => {
  it.each([
    // 5:45 ahead: the new year starts at a quarter past six in the evening, UTC.
    ['Asia/Kathmandu', '2026-12-31T18:14:59.999Z', '2026-12-31'],
    ['Asia/Kathmandu', '2026-12-31T18:15:00.000Z', '2027-01-01'],
    // 3:30 behind, in winter.
    ['America/St_Johns', '2027-01-01T03:29:59.999Z', '2026-12-31'],
    ['America/St_Johns', '2027-01-01T03:30:00.000Z', '2027-01-01'],
    ['Pacific/Kiritimati', '2028-02-28T10:00:00.000Z', '2028-02-29'],
    ['UTC', '2026-03-31T23:59:59.999Z', '2026-03-31'],
  ])('in %s, %s is on %s', (timeZone, iso, day) => {
    expect(dayOf(iso, timeZone)).toBe(day)
  })
})

describe('endOf', () => {
  it.each([
    ['UTC', '2026-03-05', '2026-03-05T23:59:00.000Z'],
    ['Asia/Dubai', '2026-03-05', '2026-03-05T19:59:00.000Z'],
    ['Asia/Kathmandu', '2026-12-31', '2026-12-31T18:14:00.000Z'],
    ['America/St_Johns', '2026-12-31', '2027-01-01T03:29:00.000Z'],
    // The day the clocks change, either way, still ends at 23:59 by them.
    ['America/New_York', '2026-03-08', '2026-03-09T03:59:00.000Z'],
    ['America/New_York', '2026-11-01', '2026-11-02T04:59:00.000Z'],
    // By half an hour.
    ['Australia/Lord_Howe', '2026-04-05', '2026-04-05T13:29:00.000Z'],
  ])('in %s, work due on %s is due at %s', (timeZone, day, iso) => {
    expect(endOf(day, timeZone)).toBe(iso)
  })

  it('is the second 23:59 when the clocks go back at midnight', () => {
    // The first was an hour before, at 02:59.
    expect(endOf('2026-04-04', 'America/Santiago')).toBe('2026-04-05T03:59:00.000Z')
  })

  it('is the last minute there is when the clocks go forward over 23:59', () => {
    const end = endOf('2026-03-28', 'America/Nuuk')
    expect(end).toBe('2026-03-29T00:59:00.000Z')
    expect(clock(end, 'America/Nuuk')).toBe('22:59')
  })
})

describe('startOf', () => {
  it.each([
    ['UTC', '2026-03-05', '2026-03-05T00:00:00.000Z'],
    ['Asia/Kathmandu', '2027-01-01', '2026-12-31T18:15:00.000Z'],
    ['America/St_Johns', '2026-06-01', '2026-06-01T02:30:00.000Z'],
  ])('in %s, %s starts at %s', (timeZone, day, iso) => {
    expect(startOf(day, timeZone)).toBe(iso)
  })

  it('is one in the morning when midnight is skipped', () => {
    const start = startOf('2026-09-06', 'America/Santiago')
    expect(start).toBe('2026-09-06T04:00:00.000Z')
    expect(clock(start, 'America/Santiago')).toBe('01:00')
  })

  it('is the first midnight when there are two', () => {
    expect(startOf('2026-11-01', 'America/Havana')).toBe('2026-11-01T04:00:00.000Z')
  })
})

describe('the days of a year', () => {
  it.each([
    'Asia/Dubai',
    'Asia/Kathmandu',
    'America/New_York',
    'America/Santiago',
    'America/Nuuk',
    'America/Havana',
    'Australia/Lord_Howe',
  ])('meet with nothing between them in %s', (timeZone) => {
    for (let day = '2026-01-01'; day < '2027-01-02'; day = addDays(day, 1)) {
      const [start, end] = [startOf(day, timeZone), endOf(day, timeZone)]
      expect([dayOf(start, timeZone), dayOf(end, timeZone)], day).toEqual([day, day])
      const next = Date.parse(startOf(addDays(day, 1), timeZone))
      expect(next - Date.parse(end), day).toBe(60_000)
    }
  })
})

describe('hourOf', () => {
  it('finds eight in the morning on a day the clocks changed in the night', () => {
    expect(hourOf('2026-03-07', 8, 'America/New_York')).toBe('2026-03-07T13:00:00.000Z')
    expect(hourOf('2026-03-08', 8, 'America/New_York')).toBe('2026-03-08T12:00:00.000Z')
    expect(hourOf('2026-11-01', 8, 'America/New_York')).toBe('2026-11-01T13:00:00.000Z')
  })

  it('takes an hour that is skipped as the one after it, and one that comes twice as the first', () => {
    expect(hourOf('2026-03-08', 2, 'America/New_York')).toBe('2026-03-08T07:00:00.000Z')
    expect(hourOf('2026-11-01', 1, 'America/New_York')).toBe('2026-11-01T05:00:00.000Z')
  })
})

describe('days with no zone', () => {
  it('count across the end of a year and a leap day', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
    expect(daysBetween('2026-12-28', '2027-01-03')).toBe(6)
    expect(daysBetween('2027-01-03', '2026-12-28')).toBe(-6)
  })

  it('belong to the week that started on the Monday before', () => {
    expect(mondayOf('2027-01-03')).toBe('2026-12-28')
    expect(mondayOf('2026-12-28')).toBe('2026-12-28')
  })
})

describe('movedTo', () => {
  const stored = '2026-03-05T12:30:00.000Z'

  it('leaves a moment alone while its day is the one shown', () => {
    expect(movedTo('2026-03-05', endOf, stored, 'Asia/Dubai')).toBe(stored)
    // Already the sixth there.
    expect(movedTo('2026-03-06', endOf, stored, 'Pacific/Kiritimati')).toBe(stored)
  })

  it('goes to the edge asked for of any other day, and of the first one', () => {
    expect(movedTo('2026-03-06', endOf, stored, 'Asia/Dubai')).toBe('2026-03-06T19:59:00.000Z')
    expect(movedTo('2026-03-06', startOf, stored, 'Asia/Dubai')).toBe('2026-03-05T20:00:00.000Z')
    expect(movedTo('2026-03-05', startOf, null, 'Asia/Dubai')).toBe('2026-03-04T20:00:00.000Z')
  })
})
