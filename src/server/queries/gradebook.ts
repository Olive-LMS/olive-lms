import { gradeCategories, gradeItems, grades, gradingSchemes } from '@/fixtures/assessment'
import { courses, terms } from '@/fixtures/catalog'
import { users } from '@/fixtures/users'
import { deriveCourseProgress } from '@/server/derive/course-progress'
import { groupItemsIntoWeeks, type GradeWeekView } from '@/server/derive/grade-weeks'
import type { UnitState } from '@/server/derive/unit-state'
import { computeCourseGrade } from '@/server/grading/compute'
import { gradesHref } from '@/lib/routes'
import { enrolledCourseIds, isEnrolled, unitStatesFor } from './enrollment'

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
}

const scheme = gradingSchemes[0]!

/**
 * Which course the gradebook opens on when the URL names none.
 *
 * The first enrolled course holding a graded item, falling back to the first
 * enrolled course. Deliberately not "most recently active": `LessonProgress`
 * carries no last-updated timestamp, a limit `buildContinueLesson` already
 * documents, so there is nothing to sort by. Three of the six enrolled
 * courses have no grade categories at all, and opening on one of those shows
 * an em-dash above an empty page.
 */
export function defaultGradebookCourseId(userId: string): string | null {
  const enrolled = enrolledCourseIds(userId)
  const gradedItemIds = new Set(grades.filter((g) => g.userId === userId).map((g) => g.gradeItemId))
  const withMarks = courses.find(
    (c) =>
      enrolled.has(c.id) && gradeItems.some((i) => i.courseId === c.id && gradedItemIds.has(i.id)),
  )
  return withMarks?.id ?? courses.find((c) => enrolled.has(c.id))?.id ?? null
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
  if (!isEnrolled(userId, courseId)) return null

  const course = courses.find((c) => c.id === courseId)
  const learner = users.find((u) => u.id === userId)
  if (!course || !learner) return null

  const enrolled = enrolledCourseIds(userId)
  const {
    units: courseUnits,
    states,
    lessons: courseLessons,
    progress: myProgress,
  } = unitStatesFor(courseId, userId, now)

  /**
   * Only `categories` is scoped to the course. Both functions below reach an
   * item through its category — `computeCourseGrade` collects each
   * category's own items, `groupItemsIntoWeeks` drops an item whose category
   * it was not given — so scoping the items as well would decide nothing,
   * and would leave neither filter testable: each would shield the other
   * from every mutation aimed at it. `groupItemsIntoWeeks`'s own contract
   * already reads this way, that filtering a category out takes its items
   * with it.
   */
  const categories = gradeCategories.filter((c) => c.courseId === courseId)
  const myGrades = grades.filter((g) => g.userId === userId)
  const courseGrade = computeCourseGrade(categories, gradeItems, myGrades, scheme)

  const term = terms.find((t) => t.id === course.termId) ?? terms[0]!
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
    tabs: courses
      .filter((c) => enrolled.has(c.id))
      .map((c) => ({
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
    weeks: groupItemsIntoWeeks(gradeItems, categories, myGrades, scheme, term.startsOn),
  }
}
