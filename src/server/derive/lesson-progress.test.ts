import { describe, expect, it } from 'vitest'
import type { Lesson, LessonProgress } from '@/fixtures/types'
import { deriveLessonProgress, remainingSeconds } from './lesson-progress'

const lesson = (id: string, durationSeconds: number, required = true): Lesson => ({
  id,
  unitId: 'u',
  ordinal: 1,
  title: id,
  subtitle: '',
  kind: 'video',
  durationSeconds,
  required,
})

const done = (lessonId: string, positionSeconds: number): LessonProgress => ({
  id: `p_${lessonId}`,
  userId: 'u',
  lessonId,
  positionSeconds,
  completedAt: '2026-05-20T10:00:00.000Z',
})

const partway = (lessonId: string, positionSeconds: number): LessonProgress => ({
  id: `p_${lessonId}`,
  userId: 'u',
  lessonId,
  positionSeconds,
  completedAt: null,
})

describe('deriveLessonProgress', () => {
  it('returns 100 for a completed lesson even when its recorded position falls short of the duration', () => {
    const l = lesson('a', 100)
    expect(deriveLessonProgress(l, done('a', 40))).toBe(100)
  })

  it('returns 0 when there is no progress row', () => {
    const l = lesson('a', 100)
    expect(deriveLessonProgress(l, undefined)).toBe(0)
  })

  it('returns 35 for 1638 of 4680 seconds', () => {
    const l = lesson('a', 4680)
    expect(deriveLessonProgress(l, partway('a', 1638))).toBe(35)
  })

  it('clamps to 100 when position overruns the duration', () => {
    const l = lesson('a', 100)
    expect(deriveLessonProgress(l, partway('a', 150))).toBe(100)
  })

  it('clamps to 0 when position is negative', () => {
    const l = lesson('a', 100)
    expect(deriveLessonProgress(l, partway('a', -10))).toBe(0)
  })

  it('returns 0 for a zero-duration lesson rather than dividing by it', () => {
    const l = lesson('a', 0)
    expect(deriveLessonProgress(l, partway('a', 0))).toBe(0)
  })
})

describe('remainingSeconds', () => {
  it('sums only unfinished lessons, subtracting positions already watched', () => {
    const lessons = [lesson('a', 100), lesson('b', 200), lesson('c', 50)]
    const progress = [
      partway('a', 40), // 60 seconds left
      done('b', 0), // finished, contributes nothing regardless of position
      // c has no progress row, so all 50 seconds remain
    ]
    expect(remainingSeconds(lessons, progress)).toBe(110)
  })

  it('does not let an overrun position push the total negative', () => {
    const lessons = [lesson('a', 100)]
    const progress = [partway('a', 150)]
    expect(remainingSeconds(lessons, progress)).toBe(0)
  })
})
