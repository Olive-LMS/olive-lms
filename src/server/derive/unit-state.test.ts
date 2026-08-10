import { describe, expect, it } from 'vitest'
import type { Lesson, LessonProgress, ReleaseRule, Unit } from '@/fixtures/types'
import { deriveUnitStates } from './unit-state'

const NOW = '2026-05-20T10:00:00.000Z'

const unit = (id: string, ordinal: number, release: ReleaseRule = { kind: 'immediate' }): Unit => ({
  id,
  courseId: 'c',
  ordinal,
  title: id,
  release,
})

const lesson = (id: string, unitId: string, required = true): Lesson => ({
  id,
  unitId,
  ordinal: 1,
  title: id,
  subtitle: '',
  kind: 'video',
  durationSeconds: 100,
  required,
})

const done = (lessonId: string): LessonProgress => ({
  id: `p_${lessonId}`,
  userId: 'u',
  lessonId,
  positionSeconds: 100,
  completedAt: NOW,
})

const partway = (lessonId: string, seconds = 40): LessonProgress => ({
  id: `p_${lessonId}`,
  userId: 'u',
  lessonId,
  positionSeconds: seconds,
  completedAt: null,
})

describe('deriveUnitStates', () => {
  it('marks a unit done when every required lesson is complete', () => {
    const states = deriveUnitStates(
      [unit('u1', 1)],
      [lesson('a', 'u1'), lesson('b', 'u1')],
      [done('a'), done('b')],
      NOW,
    )
    expect(states.u1).toBe('done')
  })

  it('marks a unit current when some but not all are complete', () => {
    const states = deriveUnitStates(
      [unit('u1', 1)],
      [lesson('a', 'u1'), lesson('b', 'u1')],
      [done('a')],
      NOW,
    )
    expect(states.u1).toBe('current')
  })

  it('marks a unit current when a lesson is merely started', () => {
    const states = deriveUnitStates([unit('u1', 1)], [lesson('a', 'u1')], [partway('a')], NOW)
    expect(states.u1).toBe('current')
  })

  it('marks a released, untouched unit available', () => {
    const states = deriveUnitStates([unit('u1', 1)], [lesson('a', 'u1')], [], NOW)
    expect(states.u1).toBe('available')
  })

  it('treats a zero position as untouched', () => {
    const states = deriveUnitStates([unit('u1', 1)], [lesson('a', 'u1')], [partway('a', 0)], NOW)
    expect(states.u1).toBe('available')
  })

  it('ignores optional lessons when deciding done', () => {
    const states = deriveUnitStates(
      [unit('u1', 1)],
      [lesson('a', 'u1'), lesson('b', 'u1', false)],
      [done('a')],
      NOW,
    )
    expect(states.u1).toBe('done')
  })

  it('locks a unit whose predecessor is unfinished', () => {
    const units = [unit('u1', 1), unit('u2', 2, { kind: 'afterUnit', unitId: 'u1' })]
    const states = deriveUnitStates(units, [lesson('a', 'u1'), lesson('b', 'u2')], [], NOW)
    expect(states).toMatchObject({ u1: 'available', u2: 'locked' })
  })

  it('releases a unit once its predecessor is complete', () => {
    const units = [unit('u1', 1), unit('u2', 2, { kind: 'afterUnit', unitId: 'u1' })]
    const states = deriveUnitStates(units, [lesson('a', 'u1'), lesson('b', 'u2')], [done('a')], NOW)
    expect(states).toMatchObject({ u1: 'done', u2: 'available' })
  })

  it('locks a unit whose date has not arrived', () => {
    const units = [unit('u1', 1, { kind: 'onDate', at: '2026-06-01T00:00:00.000Z' })]
    expect(deriveUnitStates(units, [lesson('a', 'u1')], [], NOW).u1).toBe('locked')
  })

  it('releases a unit whose date has passed', () => {
    const units = [unit('u1', 1, { kind: 'onDate', at: '2026-05-01T00:00:00.000Z' })]
    expect(deriveUnitStates(units, [lesson('a', 'u1')], [], NOW).u1).toBe('available')
  })

  it('treats a unit with no required lessons as done, so a chain cannot deadlock behind it', () => {
    const units = [unit('u1', 1), unit('u2', 2, { kind: 'afterUnit', unitId: 'u1' })]
    const states = deriveUnitStates(units, [lesson('b', 'u2')], [], NOW)
    expect(states).toMatchObject({ u1: 'done', u2: 'available' })
  })

  it('throws on a release cycle rather than looping', () => {
    const units = [
      unit('u1', 1, { kind: 'afterUnit', unitId: 'u2' }),
      unit('u2', 2, { kind: 'afterUnit', unitId: 'u1' }),
    ]
    expect(() => deriveUnitStates(units, [], [], NOW)).toThrow(/cycle/i)
  })

  it('throws when a rule names a unit that is not here', () => {
    const units = [unit('u1', 1, { kind: 'afterUnit', unitId: 'nope' })]
    expect(() => deriveUnitStates(units, [], [], NOW)).toThrow(/nope/)
  })

  it('reproduces the arrangement the design shows', () => {
    // Five complete, one part-way, one untouched, and a gated final.
    const units = [
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => unit(`u${n}`, n)),
      unit('u8', 8, { kind: 'afterUnit', unitId: 'u7' }),
    ]
    const lessons = units.map((u) => lesson(`l_${u.id}`, u.id))
    const progress = [...['u1', 'u2', 'u3', 'u4', 'u5'].map((u) => done(`l_${u}`)), partway('l_u6')]
    const states = deriveUnitStates(units, lessons, progress, NOW)
    expect(Object.values(states)).toEqual([
      'done',
      'done',
      'done',
      'done',
      'done',
      'current',
      'available',
      'locked',
    ])
  })

  it('handles a multi-level release chain: u1 -> u2 -> u3 -> u4', () => {
    const units = [
      unit('u1', 1),
      unit('u2', 2, { kind: 'afterUnit', unitId: 'u1' }),
      unit('u3', 3, { kind: 'afterUnit', unitId: 'u2' }),
      unit('u4', 4, { kind: 'afterUnit', unitId: 'u3' }),
    ]
    const lessons = units.map((u) => lesson(`l_${u.id}`, u.id))

    // Only u1 complete
    let states = deriveUnitStates(units, lessons, [done('l_u1')], NOW)
    expect(Object.values(states)).toEqual(['done', 'available', 'locked', 'locked'])

    // u1 and u2 complete
    states = deriveUnitStates(units, lessons, [done('l_u1'), done('l_u2')], NOW)
    expect(Object.values(states)).toEqual(['done', 'done', 'available', 'locked'])
  })

  it('allows a diamond: multiple paths converging on the same unit', () => {
    const units = [
      unit('u1', 1),
      unit('u2', 2, { kind: 'afterUnit', unitId: 'u1' }),
      unit('u3', 3, { kind: 'afterUnit', unitId: 'u1' }),
      unit('u4', 4, { kind: 'afterUnit', unitId: 'u2' }),
    ]
    const lessons = units.map((u) => lesson(`l_${u.id}`, u.id))

    const states = deriveUnitStates(units, lessons, [done('l_u1')], NOW)
    expect(Object.values(states)).toEqual(['done', 'available', 'available', 'locked'])
  })

  it('treats a unit as current when an optional lesson is started', () => {
    const units = [unit('u1', 1)]
    const lessons = [lesson('required', 'u1', true), lesson('optional', 'u1', false)]
    const progress = [partway('optional', 10)]

    const states = deriveUnitStates(units, lessons, progress, NOW)
    expect(states.u1).toBe('current')
  })
})
