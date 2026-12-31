import { describe, expect, it } from 'vitest'
import { closesAt, handInStatus, handInWindow, isLate } from './hand-in'

const DUE = '2026-05-20T23:59:00.000Z'
const rules = { dueAt: DUE, latePolicy: 'refuse', lateUntil: null, maxAttempts: null } as const

describe('isLate', () => {
  it('counts the whole minute a deadline names as in time', () => {
    expect(isLate('2026-05-20T23:59:59.999Z', DUE)).toBe(false)
    expect(isLate('2026-05-21T00:00:00.000Z', DUE)).toBe(true)
  })
})

describe('closesAt', () => {
  it('is the due date, a later one, or never', () => {
    const until = { ...rules, latePolicy: 'until', lateUntil: '2026-05-22T23:59:00.000Z' } as const
    expect(closesAt(rules)).toBe(DUE)
    expect(closesAt(until)).toBe('2026-05-22T23:59:00.000Z')
    expect(closesAt({ ...rules, latePolicy: 'accept' })).toBeNull()
  })

  it('is never before the due date, when that has moved past the late one', () => {
    const lateUntil = '2026-05-18T23:59:00.000Z'
    expect(closesAt({ ...rules, latePolicy: 'until', lateUntil })).toBe(DUE)
  })
})

describe('handInWindow', () => {
  const before = '2026-05-20T10:00:00.000Z'
  const after = '2026-05-21T10:00:00.000Z'

  it('closes when late work is not taken, and only then', () => {
    expect(handInWindow(rules, 0, before).closed).toBeNull()
    expect(handInWindow(rules, 0, after).closed).toBe('time')
    expect(handInWindow({ ...rules, latePolicy: 'accept' }, 0, after).closed).toBeNull()
  })

  it('closes when the attempts run out', () => {
    const two = { ...rules, maxAttempts: 2 }
    expect(handInWindow(two, 1, before)).toEqual({ closed: null, attemptsLeft: 1 })
    expect(handInWindow(two, 2, before)).toEqual({ closed: 'attempts', attemptsLeft: 0 })
    // The limit was lowered after they handed in.
    expect(handInWindow(two, 3, before)).toEqual({ closed: 'attempts', attemptsLeft: 0 })
    expect(handInWindow(rules, 50, before)).toEqual({ closed: null, attemptsLeft: null })
  })
})

describe('handInStatus', () => {
  it('says the most useful true thing', () => {
    const at = (isMarked: boolean, attemptsMade: number, now: string) =>
      handInStatus({ isMarked, attemptsMade, dueAt: DUE }, now)
    expect(at(false, 0, '2026-05-20T10:00:00.000Z')).toBe('to-do')
    expect(at(false, 0, '2026-05-21T10:00:00.000Z')).toBe('missing')
    expect(at(false, 1, '2026-05-21T10:00:00.000Z')).toBe('handed-in')
    expect(at(true, 0, '2026-05-21T10:00:00.000Z')).toBe('marked')
  })
})
