import { describe, expect, it } from 'vitest'
import { formatClock } from './format'
import { parseLength } from './length'

describe('parseLength', () => {
  it.each([
    ['12', 720],
    [' 12:34 ', 754],
    ['1:02:03', 3723],
    ['0', 0],
  ])('reads %s', (typed, seconds) => {
    expect(parseLength(typed)).toBe(seconds)
  })

  it.each(['', '12:60', '1:60:00', '-5', '12m', '1.5'])('refuses %j', (typed) => {
    expect(parseLength(typed)).toBeNull()
  })

  it('reads back what the edit form is filled with', () => {
    for (const seconds of [0, 59, 754, 3600, 3723]) {
      expect(parseLength(formatClock(seconds))).toBe(seconds)
    }
  })
})
