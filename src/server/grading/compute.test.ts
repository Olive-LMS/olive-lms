import { describe, expect, it } from 'vitest'
import type { Grade, GradeCategory, GradeItem, GradingScheme } from '@/fixtures/types'
import { computeCourseGrade, letterFor } from './compute'

const scheme: GradingScheme = {
  id: 's',
  orgId: 'o',
  name: 'Standard',
  bands: [
    { letter: 'A', min: 93, isPassing: true },
    { letter: 'A−', min: 90, isPassing: true },
    { letter: 'B+', min: 87, isPassing: true },
    { letter: 'B', min: 83, isPassing: true },
    { letter: 'B−', min: 80, isPassing: true },
    { letter: 'C+', min: 77, isPassing: true },
    { letter: 'C', min: 73, isPassing: true },
    { letter: 'C−', min: 70, isPassing: true },
    { letter: 'D+', min: 67, isPassing: true },
    { letter: 'D', min: 63, isPassing: true },
    { letter: 'D−', min: 60, isPassing: true },
    { letter: 'F', min: 0, isPassing: false },
  ],
}

const cat = (id: string, weight: number): GradeCategory => ({ id, courseId: 'c', name: id, weight })
const item = (id: string, categoryId: string, pointsPossible: number): GradeItem => ({
  id,
  courseId: 'c',
  categoryId,
  name: id,
  pointsPossible,
  dueAt: '2026-05-01T00:00:00.000Z',
})
const grade = (gradeItemId: string, points: number): Grade => ({
  id: `g_${gradeItemId}`,
  userId: 'u',
  gradeItemId,
  points,
  feedback: '',
  gradedAt: '2026-05-02T00:00:00.000Z',
})

describe('computeCourseGrade', () => {
  it('returns null when nothing is graded', () => {
    expect(computeCourseGrade([cat('a', 100)], [item('i', 'a', 10)], [], scheme)).toBeNull()
  })

  it('returns null when there are no categories at all', () => {
    expect(computeCourseGrade([], [], [], scheme)).toBeNull()
  })

  it('weights categories against each other', () => {
    const result = computeCourseGrade(
      [cat('hw', 50), cat('mid', 50)],
      [item('i1', 'hw', 50), item('i2', 'mid', 100)],
      [grade('i1', 42), grade('i2', 86)],
      scheme,
    )
    expect(result).toEqual({ percent: 85, letter: 'B' })
  })

  it('rolls several items into one category percentage', () => {
    const result = computeCourseGrade(
      [cat('as', 100)],
      [item('i1', 'as', 40), item('i2', 'as', 60)],
      [grade('i1', 38), grade('i2', 50)],
      scheme,
    )
    expect(result!.percent).toBe(88)
  })

  it('excludes an ungraded category and rescales the rest', () => {
    const result = computeCourseGrade(
      [cat('as', 40), cat('qz', 20), cat('pt', 10), cat('fin', 30)],
      [
        item('i1', 'as', 40),
        item('i2', 'as', 60),
        item('i3', 'qz', 20),
        item('i4', 'pt', 100),
        item('i5', 'fin', 100),
      ],
      [grade('i1', 38), grade('i2', 50), grade('i3', 18), grade('i4', 87)],
      scheme,
    )
    expect(result!.percent).toBeCloseTo(88.43, 2)
    expect(result!.letter).toBe('B+')
  })

  it('does not treat an ungraded category as a zero', () => {
    const result = computeCourseGrade(
      [cat('as', 40), cat('qz', 20), cat('pt', 10), cat('fin', 30)],
      [
        item('i1', 'as', 40),
        item('i2', 'as', 60),
        item('i3', 'qz', 20),
        item('i4', 'pt', 100),
        item('i5', 'fin', 100),
      ],
      [grade('i1', 38), grade('i2', 50), grade('i3', 18), grade('i4', 87)],
      scheme,
    )
    // Counting the ungraded final as zero gives 61.9 and a D−, on a course
    // the learner is passing comfortably.
    expect(result!.percent).not.toBeCloseTo(61.9, 1)
    expect(result!.letter).not.toBe('D−')
  })

  it('ignores a category whose items are all worth zero points', () => {
    const result = computeCourseGrade(
      [cat('a', 50), cat('b', 50)],
      [item('i1', 'a', 100), item('i2', 'b', 0)],
      [grade('i1', 90), grade('i2', 0)],
      scheme,
    )
    expect(result).toEqual({ percent: 90, letter: 'A−' })
  })
})

describe('letterFor', () => {
  it.each([
    [100, 'A'],
    [93, 'A'],
    [92.99, 'A−'],
    [90, 'A−'],
    [89.99, 'B+'],
    [87, 'B+'],
    [83, 'B'],
    [80, 'B−'],
    [60, 'D−'],
    [59.99, 'F'],
    [0, 'F'],
  ])('maps %s to %s', (percent, letter) => {
    expect(letterFor(percent, scheme)).toBe(letter)
  })
})
