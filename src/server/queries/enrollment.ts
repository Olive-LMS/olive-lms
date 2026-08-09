import { enrollments } from '@/fixtures/catalog'
import { lessons, units } from '@/fixtures/content'
import { lessonProgress } from '@/fixtures/progress'
import type { Lesson, Unit } from '@/fixtures/types'
import { deriveUnitStates, type UnitState } from '@/server/derive/unit-state'

/**
 * Every course a learner is enrolled in.
 *
 * Extracted because six call sites is where a repeated three-line preamble
 * stops being a coincidence: an enrollment check written six ways is an
 * enrollment check that will eventually be written a seventh way and get it
 * wrong. Replaced wholesale when a database lands — this is one query then.
 */
export function enrolledCourseIds(userId: string): Set<string> {
  return new Set(enrollments.filter((e) => e.userId === userId).map((e) => e.courseId))
}

/** The gate every course-scoped query opens with. */
export function isEnrolled(userId: string, courseId: string): boolean {
  return enrollments.some((e) => e.userId === userId && e.courseId === courseId)
}

/**
 * One course's units in order, its lessons, and every unit's derived state.
 *
 * States are resolved for the whole course at once because an `afterUnit`
 * release rule has to know whether the unit it names is complete, and that is
 * itself derived — the same reason `deriveUnitStates` takes a course rather
 * than a unit.
 */
export function unitStatesFor(
  courseId: string,
  userId: string,
  now: string,
): { units: Unit[]; states: Record<string, UnitState>; lessons: Lesson[] } {
  const courseUnits = units
    .filter((u) => u.courseId === courseId)
    .slice()
    .sort((a, b) => a.ordinal - b.ordinal)
  const unitIds = new Set(courseUnits.map((u) => u.id))
  const courseLessons = lessons.filter((l) => unitIds.has(l.unitId))
  const myProgress = lessonProgress.filter((p) => p.userId === userId)

  return {
    units: courseUnits,
    lessons: courseLessons,
    states: deriveUnitStates(courseUnits, courseLessons, myProgress, now),
  }
}
