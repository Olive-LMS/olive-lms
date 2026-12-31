import { eq } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { assignments, gradeItems, grades, terms, users } from '@/db/schema'
import { deriveCourseProgress } from '@/server/derive/course-progress'
import { groupItemsIntoWeeks, type GradeWeekView } from '@/server/derive/grade-weeks'
import type { UnitState } from '@/server/derive/unit-state'
import { computeCourseGrade } from '@/server/grading/compute'
import { assignmentHref, gradesHref } from '@/lib/routes'
import { assessmentFor } from './assessment'
import { courseStanding, enrolledCourses } from './enrollment'

export type ChainNode = { id: string; ordinal: number; title: string; state: UnitState }
export type GradebookTab = { courseId: string; code: string; href: string; isCurrent: boolean }

export type GradebookView = {
  tabs: GradebookTab[]
  courseName: string
  learnerName: string
  learnerProgram: string
  progressPercent: number
  chain: ChainNode[]
  statusLabel: string
  /** The letter, or an em-dash when nothing in the course is graded. */
  gradeLabel: string
  weeks: GradeWeekView[]
  /** By item id, for the items work is handed in for. */
  handInHrefs: Record<string, string>
}

/**
 * Which course the gradebook opens on when the URL names none.
 *
 * The first enrolled course holding a mark, falling back to the first
 * enrolled course: opening on a course with nothing graded shows an em-dash
 * above an empty page. Null for someone enrolled in nothing.
 */
export async function defaultGradebookCourseId(userId: string): Promise<string | null> {
  const enrolled = await enrolledCourses(userId)
  const marked = await getDb()
    .selectDistinct({ courseId: gradeItems.courseId })
    .from(grades)
    .innerJoin(gradeItems, eq(gradeItems.id, grades.gradeItemId))
    .where(eq(grades.userId, userId))
  const markedIds = new Set(marked.map((m) => m.courseId))
  return (enrolled.find((c) => markedIds.has(c.id)) ?? enrolled[0])?.id ?? null
}

/**
 * One course's gradebook: the learner, the unit chain, the course grade, and
 * the weeks its items fall in.
 *
 * The source design reaches this screen through lesson breadcrumbs and titles
 * it with a lesson pill while showing course-level data throughout. Neither
 * is reproduced — they describe a scoping this screen does not have.
 */
export async function getGradebook(
  userId: string,
  courseId: string,
  now: string,
): Promise<GradebookView | null> {
  // The enrolled courses are the tab strip and the gate at once: a course that
  // is not among them does not exist as far as this learner is concerned.
  const enrolled = await enrolledCourses(userId)
  const course = enrolled.find((c) => c.id === courseId)
  if (!course) return null

  const db = getDb()
  const [
    [learner],
    [term],
    { units: courseUnits, states, lessons: courseLessons, progress: myProgress },
    { categories, items, grades: myGrades, scheme },
    collected,
  ] = await Promise.all([
    db.select().from(users).where(eq(users.id, userId)),
    db.select().from(terms).where(eq(terms.id, course.termId)),
    courseStanding(courseId, userId, now),
    assessmentFor(course, userId),
    db
      .select({ gradeItemId: assignments.gradeItemId })
      .from(assignments)
      .innerJoin(gradeItems, eq(gradeItems.id, assignments.gradeItemId))
      .where(eq(gradeItems.courseId, courseId)),
  ])
  if (!learner || !term) return null

  const courseGrade = computeCourseGrade(categories, items, myGrades, scheme)
  const progressPercent = deriveCourseProgress(courseLessons, myProgress)

  /**
   * Whether the course is finished, from the lesson rows rather than from
   * `progressPercent`. `deriveCourseProgress` rounds for display: at 199 of
   * 200 required lessons it returns `Math.round(99.5)` — 100 — and a label
   * reading that number would tell a learner with a lesson still to go that
   * they are done. `deriveUnitStates` resolves the same question from the
   * rows, and every unit `done` is every required lesson complete.
   *
   * The `required` guard is what keeps a course with nothing in it out of
   * "Complete". `deriveUnitStates` calls a unit with no required lessons
   * `done` vacuously — it has to, or an empty unit would deadlock every unit
   * released behind it — so a course of such units is entirely `done` for a
   * learner who has opened none of it, beside a ring reading 0%.
   */
  const isComplete =
    courseLessons.some((l) => l.required) && courseUnits.every((u) => states[u.id] === 'done')

  return {
    tabs: enrolled.map((c) => ({
      courseId: c.id,
      code: c.code,
      href: gradesHref(c.id),
      isCurrent: c.id === courseId,
    })),
    courseName: course.name,
    learnerName: learner.name,
    learnerProgram: learner.program,
    progressPercent,
    chain: courseUnits.map((u) => ({
      id: u.id,
      ordinal: u.ordinal,
      title: u.title,
      state: states[u.id]!,
    })),
    statusLabel: isComplete ? 'Complete' : 'In-progress',
    gradeLabel: courseGrade ? courseGrade.letter : '—',
    weeks: groupItemsIntoWeeks(items, categories, myGrades, scheme, term.startsOn),
    handInHrefs: Object.fromEntries(
      collected.map((a) => [a.gradeItemId, assignmentHref(courseId, a.gradeItemId)]),
    ),
  }
}
