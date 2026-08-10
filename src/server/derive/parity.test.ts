import { describe, expect, it } from 'vitest'
import { courses } from '@/fixtures/catalog'
import { lessons, units } from '@/fixtures/content'
import { gradeCategories, gradeItems, grades, gradingSchemes } from '@/fixtures/assessment'
import { REFERENCE_NOW } from '@/fixtures/now'
import { lessonProgress } from '@/fixtures/progress'
import { CURRENT_USER_ID } from '@/fixtures/users'
import { computeCourseGrade } from '@/server/grading/compute'
import { deriveCourseProgress } from './course-progress'
import { deriveUnitStates } from './unit-state'

const scheme = gradingSchemes[0]!
const mine = lessonProgress.filter((p) => p.userId === CURRENT_USER_ID)

const forCourse = (code: string) => {
  const course = courses.find((c) => c.code === code)!
  const courseUnits = units
    .filter((u) => u.courseId === course.id)
    .sort((a, b) => a.ordinal - b.ordinal)
  const unitIds = new Set(courseUnits.map((u) => u.id))
  const courseLessons = lessons.filter((l) => unitIds.has(l.unitId))
  return { course, courseUnits, courseLessons }
}

describe('the fixtures reproduce the design', () => {
  it.each([
    ['PSY101', 70],
    ['SOC101', 45],
    ['MAT201', 28],
    ['PHY101', 12],
    ['PHI102', 0],
    ['POL101', 0],
  ])('%s reads %i%% complete', (code, expected) => {
    const { courseLessons } = forCourse(code)
    expect(deriveCourseProgress(courseLessons, mine)).toBe(expected)
  })

  it.each([
    ['PSY101', 'B+'],
    ['SOC101', 'A−'],
    ['MAT201', 'B'],
  ])('%s reads %s', (code, letter) => {
    const { course } = forCourse(code)
    const result = computeCourseGrade(
      gradeCategories.filter((c) => c.courseId === course.id),
      gradeItems.filter((i) => i.courseId === course.id),
      grades.filter((g) => g.userId === CURRENT_USER_ID),
      scheme,
    )
    expect(result?.letter).toBe(letter)
  })

  it.each(['PHY101', 'PHI102', 'POL101'])('%s has no grade at all', (code) => {
    const { course } = forCourse(code)
    const result = computeCourseGrade(
      gradeCategories.filter((c) => c.courseId === course.id),
      gradeItems.filter((i) => i.courseId === course.id),
      grades.filter((g) => g.userId === CURRENT_USER_ID),
      scheme,
    )
    expect(result).toBeNull()
  })

  it.each([
    ['PSY101', ['done', 'done', 'done', 'done', 'done', 'current', 'available', 'locked']],
    ['SOC101', ['done', 'done', 'current', 'locked']],
    ['MAT201', ['done', 'current', 'locked']],
    ['PHY101', ['current', 'locked']],
    ['PHI102', ['available']],
    ['POL101', ['available']],
  ])('%s shows the unit states the journey draws', (code, expected) => {
    const { courseUnits, courseLessons } = forCourse(code)
    const states = deriveUnitStates(courseUnits, courseLessons, mine, REFERENCE_NOW)
    expect(courseUnits.map((u) => states[u.id])).toEqual(expected)
  })

  it('puts PSY101 at 88.43%, the figure renormalization produces', () => {
    const course = courses.find((c) => c.code === 'PSY101')!
    const result = computeCourseGrade(
      gradeCategories.filter((c) => c.courseId === course.id),
      gradeItems.filter((i) => i.courseId === course.id),
      grades.filter((g) => g.userId === CURRENT_USER_ID),
      scheme,
    )
    expect(result!.percent).toBeCloseTo(88.43, 2)
  })
})
