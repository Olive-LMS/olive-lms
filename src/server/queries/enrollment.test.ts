import { describe, expect, it } from 'vitest'
import { REFERENCE_NOW } from '@/fixtures/now'
import { enrolledCourseIds, isEnrolled, unitStatesFor } from './enrollment'

describe('enrolledCourseIds', () => {
  it('returns every course the learner is enrolled in', () => {
    expect(enrolledCourseIds('usr_donna').size).toBe(6)
  })

  it('returns nothing for someone enrolled in nothing', () => {
    expect(enrolledCourseIds('usr_nobody').size).toBe(0)
  })
})

describe('isEnrolled', () => {
  it('is true for an enrolled course and false for an unknown one', () => {
    expect(isEnrolled('usr_donna', 'crs_psy101')).toBe(true)
    expect(isEnrolled('usr_donna', 'crs_nothing')).toBe(false)
  })
})

describe('unitStatesFor', () => {
  it('orders units by ordinal and resolves a state for each', () => {
    const { units, states } = unitStatesFor('crs_psy101', 'usr_donna', REFERENCE_NOW)
    expect(units.map((u) => u.ordinal)).toEqual([...units.map((u) => u.ordinal)].sort((a, b) => a - b))
    for (const unit of units) expect(states[unit.id], unit.id).toBeDefined()
  })

  it('resolves states from the named learner’s progress, not everyone’s', () => {
    const mine = unitStatesFor('crs_psy101', 'usr_donna', REFERENCE_NOW)
    const stranger = unitStatesFor('crs_psy101', 'usr_nobody', REFERENCE_NOW)
    expect(mine.states).not.toEqual(stranger.states)
  })

  it('returns nothing for a course with no units', () => {
    expect(unitStatesFor('crs_nothing', 'usr_donna', REFERENCE_NOW).units).toEqual([])
  })
})
