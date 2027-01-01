import { describe, expect, it } from 'vitest'
import { canonicalLocale, directionOf, isTimeZone, timeZoneNames } from './locale'

describe('isTimeZone', () => {
  it.each(['Asia/Dubai', 'America/Argentina/Buenos_Aires', 'Asia/Kolkata', 'Europe/Kyiv', 'UTC'])(
    'knows %s',
    (name) => expect(isTimeZone(name)).toBe(true),
  )

  // An offset is not a zone: it cannot say when the clocks change.
  it.each(['', 'Asia/Dubay', 'Dubai', 'Asia', 'GMT+4', '+04:00', '-0330'])('refuses "%s"', (name) =>
    expect(isTimeZone(name)).toBe(false),
  )
})

describe('timeZoneNames', () => {
  it('offers each zone once, UTC first, and nothing it would then refuse', () => {
    const names = timeZoneNames()
    expect(names[0]).toBe('UTC')
    expect(names).toContain('Asia/Dubai')
    expect(new Set(names).size).toBe(names.length)
    expect(names.filter((name) => !isTimeZone(name))).toEqual([])
  })
})

describe('canonicalLocale', () => {
  it.each([
    ['en', 'en'],
    [' EN-gb ', 'en-GB'],
    ['ar-ae', 'ar-AE'],
    ['zh-hant-tw', 'zh-Hant-TW'],
  ])('writes "%s" as %s', (typed, tag) => expect(canonicalLocale(typed)).toBe(tag))

  it.each(['', 'en_US', 'english', 'zz-ZZ'])('refuses "%s"', (typed) =>
    expect(canonicalLocale(typed)).toBeNull(),
  )
})

describe('directionOf', () => {
  it.each(['ar', 'ar-AE', 'he', 'fa-IR', 'ur-PK', 'ar-XB'])('writes %s right to left', (locale) =>
    expect(directionOf(locale)).toBe('rtl'),
  )
  it.each(['en', 'de-CH', 'ja', 'en-XA', 'ar-Latn'])('writes %s left to right', (locale) =>
    expect(directionOf(locale)).toBe('ltr'),
  )
})
