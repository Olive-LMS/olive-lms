import { describe, expect, it } from 'vitest'
import { gradingSchemes } from '@/fixtures/assessment'
import { passingFloor } from './grade-weeks'

const scheme = gradingSchemes[0]!

describe('passingFloor', () => {
  it('is the lowest floor among the passing bands', () => {
    expect(passingFloor(scheme)).toBe(60)
  })

  it('ignores band order rather than assuming the last band fails', () => {
    const reversed = { ...scheme, bands: [...scheme.bands].reverse() }
    expect(passingFloor(reversed)).toBe(60)
  })

  it('is unreachable when nothing passes, so no score is credited by accident', () => {
    const none = { ...scheme, bands: scheme.bands.map((b) => ({ ...b, isPassing: false })) }
    expect(passingFloor(none)).toBe(Number.POSITIVE_INFINITY)
  })
})
