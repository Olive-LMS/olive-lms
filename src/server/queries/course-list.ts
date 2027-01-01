import { deriveCourseProgress } from '@/server/derive/course-progress'
import { courseStandings, enrolledCourses } from './enrollment'
import { currentTerm } from './terms'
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

export type CourseListView = { termName: string | null; courses: CourseListCourse[] }

/**
 * Every course a learner is enrolled in, with the progress and unit states
 * `src/server/derive/parity.test.ts` pins against the design.
 */
export async function getCourseList(
  userId: string,
  now: string,
  timeZone: string,
): Promise<CourseListView> {
  const enrolled = await enrolledCourses(userId)
  const [standings, term] = await Promise.all([
    courseStandings(
      enrolled.map((c) => c.id),
      userId,
      now,
    ),
    currentTerm(enrolled, now, timeZone),
  ])

  return {
    termName: term?.name ?? null,
    courses: enrolled.map((course) => {
      const { units, lessons, states, progress } = standings.get(course.id)!
      return {
        id: course.id,
        code: course.code,
        name: course.name,
        tagline: course.tagline,
        progress: deriveCourseProgress(lessons, progress),
        href: courseHref(course.id),
        units: units.map((u) => ({
          id: u.id,
          ordinal: u.ordinal,
          title: u.title,
          state: states[u.id]!,
        })),
      }
    }),
  }
}
