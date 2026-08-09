import { courses, terms } from '@/fixtures/catalog'
import { lessonProgress } from '@/fixtures/progress'
import { deriveCourseProgress } from '@/server/derive/course-progress'
import { enrolledCourseIds as getEnrolledCourseIds, unitStatesFor } from './enrollment'
import type { UnitState } from '@/server/derive/unit-state'
import { courseHref } from '@/lib/routes'

export type CourseListUnit = { id: string; ordinal: number; title: string; state: UnitState }

export type CourseListCourse = {
  id: string
  code: string
  name: string
  tagline: string
  progress: number
  href: string
  units: CourseListUnit[]
}

export type CourseListView = { termName: string; courses: CourseListCourse[] }

/**
 * Every course a learner is enrolled in, with the progress and unit states
 * `src/server/derive/parity.test.ts` pins against the design.
 *
 * Async even though every fixture read inside it is synchronous, for the same
 * reason `getDashboard` is: the body is the seam a real database call
 * replaces later, and only a promise-returning signature lets that
 * replacement happen without changing whatever calls this.
 */
export async function getCourseList(userId: string, now: string): Promise<CourseListView> {
  const enrolledCourseIds = getEnrolledCourseIds(userId)
  const myProgress = lessonProgress.filter((p) => p.userId === userId)

  // `courses` is already in catalog order, and `.filter` preserves it.
  const enrolledCourses = courses.filter((c) => enrolledCourseIds.has(c.id))

  const courseViews: CourseListCourse[] = enrolledCourses.map((course) => {
    const { units: courseUnits, lessons: courseLessons, states } = unitStatesFor(course.id, userId, now)

    return {
      id: course.id,
      code: course.code,
      name: course.name,
      tagline: course.tagline,
      progress: deriveCourseProgress(courseLessons, myProgress),
      href: courseHref(course.id),
      units: courseUnits.map((u) => ({ id: u.id, ordinal: u.ordinal, title: u.title, state: states[u.id]! })),
    }
  })

  const term = terms.find((t) => t.id === enrolledCourses[0]?.termId) ?? terms[0]!

  return { termName: term.name, courses: courseViews }
}
