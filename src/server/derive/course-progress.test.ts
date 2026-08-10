import { describe, expect, it } from 'vitest'
import type { Lesson, LessonProgress } from '@/fixtures/types'
import { deriveCourseProgress } from './course-progress'

const lesson = (id: string, required = true): Lesson => ({
  id,
  unitId: 'u',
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
  completedAt: '2026-05-20T10:00:00.000Z',
})

const run = (total: number, complete: number, required = true) => {
  const lessons = Array.from({ length: total }, (_, i) => lesson(`l${i}`, required))
  return deriveCourseProgress(
    lessons,
    lessons.slice(0, complete).map((l) => done(l.id)),
  )
}

describe('deriveCourseProgress', () => {
  it('returns 0 for a course with no lessons', () => {
    expect(deriveCourseProgress([], [])).toBe(0)
  })

  it('returns 0 when nothing is complete', () => {
    expect(run(4, 0)).toBe(0)
  })

  it('rounds 23 of 40 up, which dividing first does not', () => {
    // (23 / 40) * 100 is 57.49999999999999 and rounds to 57; (23 * 100) / 40
    // is exactly 57.5 and rounds to 58. Multiplying first is what makes the
    // displayed figure match the ratio.
    expect(run(40, 23)).toBe(58)
  })

  it.each([
    [20, 14, 70],
    [20, 9, 45],
    [25, 3, 12],
    [4, 0, 0],
    [10, 10, 100],
  ])('returns %i of %i as %i%%', (total, complete, expected) => {
    expect(run(total, complete)).toBe(expected)
  })

  it('excludes optional lessons from both sides of the ratio', () => {
    const lessons = [lesson('a'), lesson('b'), lesson('c', false)]
    expect(deriveCourseProgress(lessons, [done('a')])).toBe(50)
  })

  it('does not let a completed optional lesson move the percentage', () => {
    const lessons = [lesson('a'), lesson('b'), lesson('c', false)]
    expect(deriveCourseProgress(lessons, [done('a'), done('c')])).toBe(50)
  })

  it('does not count a started-but-unfinished lesson', () => {
    const lessons = [lesson('a'), lesson('b')]
    const partway: LessonProgress = {
      id: 'p',
      userId: 'u',
      lessonId: 'a',
      positionSeconds: 99,
      completedAt: null,
    }
    expect(deriveCourseProgress(lessons, [partway])).toBe(0)
  })
})
