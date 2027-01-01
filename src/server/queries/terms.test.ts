import { describe, expect, it } from 'vitest'
import type { Term } from '@/fixtures/types'
import { isWithin, pickTerm } from './terms'

const term = (id: string, startsOn: string, endsOn: string): Term => ({
  id,
  name: id,
  startsOn,
  endsOn,
})
const winter = term('winter', '2026-01-05', '2026-04-10')
const spring = term('spring', '2026-04-06', '2026-08-14')
const autumn = term('autumn', '2026-09-07', '2026-12-18')
const all = [autumn, winter, spring]

describe('pickTerm', () => {
  it('picks the term under way, whatever order they come in', () => {
    expect(pickTerm(all, '2026-02-01T00:00:00.000Z', 'UTC')?.id).toBe('winter')
  })

  it('picks the later of two terms that overlap', () => {
    expect(pickTerm(all, '2026-04-08T00:00:00.000Z', 'UTC')?.id).toBe('spring')
  })

  it('picks the last to have started when none is under way', () => {
    expect(pickTerm(all, '2026-08-20T00:00:00.000Z', 'UTC')?.id).toBe('spring')
  })

  it('picks the first to come when none has started', () => {
    expect(pickTerm(all, '2025-12-01T00:00:00.000Z', 'UTC')?.id).toBe('winter')
  })

  it('moves on to a term at midnight where the institution is', () => {
    expect(pickTerm(all, '2026-04-05T18:14:00.000Z', 'Asia/Kathmandu')?.id).toBe('winter')
    expect(pickTerm(all, '2026-04-05T18:15:00.000Z', 'Asia/Kathmandu')?.id).toBe('spring')
    expect(pickTerm(all, '2026-09-07T02:29:00.000Z', 'America/St_Johns')?.id).toBe('spring')
    expect(pickTerm(all, '2026-09-07T02:30:00.000Z', 'America/St_Johns')?.id).toBe('autumn')
  })

  it('answers null when there are none', () => {
    expect(pickTerm([], '2026-02-01T00:00:00.000Z', 'UTC')).toBeNull()
  })
})

describe('isWithin', () => {
  it('counts the whole of the last day', () => {
    expect(isWithin(winter, '2026-04-10T23:59:00.000Z', 'UTC')).toBe(true)
    expect(isWithin(winter, '2026-04-11T00:00:00.000Z', 'UTC')).toBe(false)
  })

  it('begins and ends at midnight where the institution is', () => {
    const within = (now: string, zone: string) => isWithin(winter, now, zone)
    expect(within('2026-04-10T18:15:00.000Z', 'Asia/Kathmandu')).toBe(false)
    expect(within('2026-04-11T02:29:00.000Z', 'America/St_Johns')).toBe(true)
    expect(within('2026-01-04T18:15:00.000Z', 'Asia/Kathmandu')).toBe(true)
    expect(within('2026-01-05T03:29:00.000Z', 'America/St_Johns')).toBe(false)
  })
})
