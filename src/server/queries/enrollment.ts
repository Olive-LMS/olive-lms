import { and, asc, eq, inArray, isNotNull, or } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { courses, enrollments, lessonProgress, lessons, units } from '@/db/schema'
import type { Course, Lesson, LessonProgress, ReleaseRule, Unit } from '@/fixtures/types'
import type { CurrentUser } from '@/server/auth/current-user'
import { deriveUnitStates, type UnitState } from '@/server/derive/unit-state'

/**
 * Whether an enrollment lets someone open its course. A draft is open only to
 * the people teaching it, who see it here exactly as a student will.
 */
export const isOpen = or(isNotNull(courses.publishedAt), eq(enrollments.role, 'instructor'))

/** Every course a learner can open, in catalog order. */
export async function enrolledCourses(userId: string): Promise<Course[]> {
  const rows = await getDb()
    .select({ course: courses })
    .from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .where(and(eq(enrollments.userId, userId), isOpen))
    .orderBy(asc(courses.catalogOrder), asc(courses.code), asc(courses.id))
  return rows.map((r) => r.course)
}

/** The gate every course-scoped query opens with. */
export async function isEnrolled(userId: string, courseId: string): Promise<boolean> {
  const rows = await getDb()
    .select({ id: enrollments.id })
    .from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, courseId), isOpen))
    .limit(1)
  return rows.length > 0
}

/**
 * One course's units in order, its lessons in order, every unit's derived
 * state, and the learner's own progress through those lessons.
 */
export type CourseStanding = {
  units: Unit[]
  lessons: Lesson[]
  states: Record<string, UnitState>
  progress: LessonProgress[]
}

/** Rebuilds the rule from its columns. `units_release_check` guarantees the pairing. */
function releaseRuleOf(row: typeof units.$inferSelect): ReleaseRule {
  switch (row.releaseKind) {
    case 'immediate':
      return { kind: 'immediate' }
    case 'afterUnit':
      return { kind: 'afterUnit', unitId: row.releaseAfterUnitId! }
    case 'onDate':
      return { kind: 'onDate', at: row.releaseAt! }
  }
}

/**
 * The standing of several courses at once, keyed by course id.
 *
 * Three queries however many courses are asked for, rather than three each.
 * States are resolved a whole course at a time because an `afterUnit` rule
 * has to know whether the unit it names is complete, and that is itself
 * derived.
 */
export async function courseStandings(
  courseIds: readonly string[],
  userId: string,
  now: string,
): Promise<Map<string, CourseStanding>> {
  if (courseIds.length === 0) return new Map()
  const db = getDb()
  const inTheseCourses = inArray(units.courseId, [...courseIds])

  const [unitRows, lessonRows, progressRows] = await Promise.all([
    db.select().from(units).where(inTheseCourses).orderBy(asc(units.ordinal), asc(units.id)),
    db
      .select({ lesson: lessons, courseId: units.courseId })
      .from(lessons)
      .innerJoin(units, eq(units.id, lessons.unitId))
      .where(inTheseCourses)
      .orderBy(asc(units.ordinal), asc(lessons.ordinal), asc(lessons.id)),
    db
      .select({ progress: lessonProgress, courseId: units.courseId })
      .from(lessonProgress)
      .innerJoin(lessons, eq(lessons.id, lessonProgress.lessonId))
      .innerJoin(units, eq(units.id, lessons.unitId))
      .where(and(eq(lessonProgress.userId, userId), inTheseCourses)),
  ])

  return new Map(
    courseIds.map((courseId) => {
      const courseUnits = unitRows
        .filter((u) => u.courseId === courseId)
        .map((u): Unit => ({
          id: u.id,
          courseId: u.courseId,
          ordinal: u.ordinal,
          title: u.title,
          release: releaseRuleOf(u),
        }))
      const courseLessons = lessonRows.filter((l) => l.courseId === courseId).map((l) => l.lesson)
      const progress = progressRows.filter((p) => p.courseId === courseId).map((p) => p.progress)
      return [
        courseId,
        {
          units: courseUnits,
          lessons: courseLessons,
          progress,
          states: deriveUnitStates(courseUnits, courseLessons, progress, now),
        },
      ]
    }),
  )
}

/** `courseStandings` for a single course. */
export async function courseStanding(
  courseId: string,
  userId: string,
  now: string,
): Promise<CourseStanding> {
  return (await courseStandings([courseId], userId, now)).get(courseId)!
}

export type OpenLesson = typeof lessons.$inferSelect

/** The lesson, if this person could open it at `now`, which `getLesson` decides the same way. */
export async function openLesson(
  user: Pick<CurrentUser, 'id' | 'orgId'>,
  lessonId: string,
  now: string,
): Promise<OpenLesson | null> {
  const [found] = await getDb()
    .select({ lesson: lessons, courseId: units.courseId })
    .from(lessons)
    .innerJoin(units, eq(units.id, lessons.unitId))
    .where(and(eq(lessons.id, lessonId), eq(lessons.orgId, user.orgId)))
  if (!found || !(await isEnrolled(user.id, found.courseId))) return null
  const { states } = await courseStanding(found.courseId, user.id, now)
  return states[found.lesson.unitId] === 'locked' ? null : found.lesson
}
