import { enrollments } from '@/fixtures/catalog'
import { lessons, units } from '@/fixtures/content'
import { lessonProgress } from '@/fixtures/progress'
import type { Lesson, LessonProgress, Unit } from '@/fixtures/types'
import { deriveUnitStates, type UnitState } from '@/server/derive/unit-state'

/**
 * Every course a learner is enrolled in.
 *
 * Extracted because seven call sites is where a repeated few-line preamble
 * stops being a coincidence: an enrollment check written seven ways is an
 * enrollment check that will eventually be written an eighth way and get it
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
 * One course's units in order, its lessons, every unit's derived state, and
 * the learner's own progress against them.
 *
 * States are resolved for the whole course at once because an `afterUnit`
 * release rule has to know whether the unit it names is complete, and that is
 * itself derived — the same reason `deriveUnitStates` takes a course rather
 * than a unit.
 *
 * `units` is always sorted by ordinal, even though `deriveUnitStates` itself
 * has no opinion on the order it receives them in: every value in `states` is
 * reached through `unitById`/`lessonsByUnit`/`progressByLesson`, three `Map`s
 * keyed by id, and the `afterUnit` cycle guard opens and fully unwinds within
 * one top-level unit's own resolution, so no unit's computed state depends on
 * where any other unit — including itself — sits in the input array. Sorting
 * is for the two callers (`getCourseList`, `getCourseDetail`) that render
 * `units` as an ordered stepper; `getLesson` only ever reads `states` by id
 * and never looks at `units`' order at all, so the sort costs it nothing —
 * cheaper to apply unconditionally here than to make it conditional on which
 * caller asked.
 *
 * `progress` is the same `lessonProgress` filter every caller needs anyway —
 * `deriveCourseProgress` at two call sites, `progressByLesson` and
 * `remainingSeconds` at the third — returned rather than left for each to
 * recompute, the same reasoning that put `units`, `lessons`, and `states`
 * here in the first place.
 */
export function unitStatesFor(
  courseId: string,
  userId: string,
  now: string,
): {
  units: Unit[]
  states: Record<string, UnitState>
  lessons: Lesson[]
  progress: LessonProgress[]
} {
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
    progress: myProgress,
    states: deriveUnitStates(courseUnits, courseLessons, myProgress, now),
  }
}
