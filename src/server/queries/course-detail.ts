import { courses, enrollments } from '@/fixtures/catalog'
import { activityEvents } from '@/fixtures/activity'
import { lessons, units } from '@/fixtures/content'
import { lessonProgress } from '@/fixtures/progress'
import { gradeCategories, gradeItems, gradingSchemes, grades } from '@/fixtures/assessment'
import { users } from '@/fixtures/users'
import type { ActivityEvent, Lesson, LessonProgress, User } from '@/fixtures/types'
import { deriveCourseProgress } from '@/server/derive/course-progress'
import { deriveUnitStates } from '@/server/derive/unit-state'
import type { UnitState } from '@/server/derive/unit-state'
import { computeCourseGrade } from '@/server/grading/compute'
import { formatRelative } from '@/lib/format'
import { lessonHref } from '@/lib/routes'
import type { ActivityRowView } from './dashboard'

export type JourneyUnit = {
  id: string
  ordinal: number
  title: string
  state: UnitState
  detail: { label: string; description: string; badge: string; href: string } | null
}

export type TeamworkView = { id: string; body: string; agoLabel: string; actorName: string }

export type CourseDetailView = {
  id: string
  code: string
  name: string
  progress: number
  grade: { percent: number; letter: string } | null
  units: JourneyUnit[]
  teamwork: TeamworkView[]
  updates: ActivityRowView[]
}

const LESSON_KIND_BADGE: Record<Lesson['kind'], string> = {
  video: 'Video',
  reading: 'Reading',
  practice: 'Practice',
  quiz: 'Quiz',
}

/** A unit's first lesson, in ordinal order, the learner has not completed. */
function firstIncompleteLesson(
  unitLessons: readonly Lesson[],
  progressByLesson: ReadonlyMap<string, LessonProgress>,
): Lesson | null {
  return unitLessons.find((l) => progressByLesson.get(l.id)?.completedAt == null) ?? null
}

/**
 * One course's journey screen: progress, grade, the unit stepper — with an
 * inline detail card for whichever unit the learner is currently in — team
 * activity, and course updates.
 *
 * Async even though every fixture read inside it is synchronous, for the
 * same reason `getDashboard` and `getCourseList` are: the body is the seam a
 * real database call replaces later, and only a promise-returning signature
 * lets that replacement happen without changing whatever calls this.
 */
export async function getCourseDetail(
  userId: string,
  courseId: string,
  now: string,
): Promise<CourseDetailView | null> {
  const enrolledCourseIds = new Set(enrollments.filter((e) => e.userId === userId).map((e) => e.courseId))
  const course = courses.find((c) => c.id === courseId && enrolledCourseIds.has(c.id))
  if (!course) return null

  const myProgress = lessonProgress.filter((p) => p.userId === userId)
  const progressByLesson = new Map(myProgress.map((p) => [p.lessonId, p]))

  const courseUnits = units
    .filter((u) => u.courseId === course.id)
    .slice()
    .sort((a, b) => a.ordinal - b.ordinal)
  const unitIds = new Set(courseUnits.map((u) => u.id))
  const courseLessons = lessons.filter((l) => unitIds.has(l.unitId))
  const states = deriveUnitStates(courseUnits, courseLessons, myProgress, now)

  // `detail` drives the inline card the design inserts beneath the unit the
  // learner is currently working through, so it is non-null only for the
  // `current` unit — never `done`, `available`, or `locked` — and its href
  // points at that unit's first incomplete lesson, not its first lesson.
  const journeyUnits: JourneyUnit[] = courseUnits.map((unit) => {
    const state = states[unit.id]!
    let detail: JourneyUnit['detail'] = null

    if (state === 'current') {
      const unitLessons = courseLessons
        .filter((l) => l.unitId === unit.id)
        .slice()
        .sort((a, b) => a.ordinal - b.ordinal)
      const next = firstIncompleteLesson(unitLessons, progressByLesson)
      if (next) {
        detail = {
          label: next.title,
          description: next.subtitle,
          badge: LESSON_KIND_BADGE[next.kind],
          href: lessonHref(course.id, unit.id, next.id),
        }
      }
    }

    return { id: unit.id, ordinal: unit.ordinal, title: unit.title, state, detail }
  })

  const scheme = gradingSchemes[0]!
  const gradeResult = computeCourseGrade(
    gradeCategories.filter((c) => c.courseId === course.id),
    gradeItems.filter((i) => i.courseId === course.id),
    grades.filter((g) => g.userId === userId),
    scheme,
  )
  // `computeCourseGrade` returns an unrounded percent by design — callers
  // round for display, so that happens here rather than inside it.
  const grade = gradeResult ? { percent: Math.round(gradeResult.percent), letter: gradeResult.letter } : null

  // Team activity is the learner's own teamwork notifications across every
  // course they are enrolled in, not just this one — filtered by userId,
  // never by courseId. That makes userId the only thing scoping this list to
  // one person, so `activityEvents` carries a teamwork row owned by another
  // learner (`act_carl_teamwork_1`) purely so dropping the check has a
  // visible consequence. An event whose actor cannot be resolved is dropped
  // rather than shown with a placeholder name.
  const teamwork: TeamworkView[] = activityEvents
    .filter((e) => e.userId === userId && e.kind === 'teamwork')
    .reduce<{ event: ActivityEvent; actor: User }[]>((rows, event) => {
      const actor = users.find((u) => u.id === event.actorId)
      if (actor) rows.push({ event, actor })
      return rows
    }, [])
    .sort((a, b) => Date.parse(b.event.occurredAt) - Date.parse(a.event.occurredAt))
    .map(({ event, actor }) => ({
      id: event.id,
      body: event.body,
      agoLabel: formatRelative(event.occurredAt, now),
      actorName: actor.name,
    }))

  // Updates are this course's own activity feed, excluding teamwork rows
  // (already shown above). Both clauses of the filter carry their own weight
  // and the fixtures make each one visible: `activityEvents` is catalog-wide
  // rather than pre-scoped to one learner, so dropping `userId` lets
  // `act_anisha_overdue_1` through; and a learner's rows span every course
  // they are enrolled in, so dropping `courseId` renders Donna's SOC101
  // overdue notice (`act_donna_overdue_1`) inside PSY101's updates rail.
  const updates: ActivityRowView[] = activityEvents
    .filter((e) => e.userId === userId && e.courseId === course.id && e.kind !== 'teamwork')
    .slice()
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
    .map((event) => ({
      id: event.id,
      body: event.body,
      agoLabel: formatRelative(event.occurredAt, now),
      kind: event.kind,
      href: '/notifications',
    }))

  return {
    id: course.id,
    code: course.code,
    name: course.name,
    progress: deriveCourseProgress(courseLessons, myProgress),
    grade,
    units: journeyUnits,
    teamwork,
    updates,
  }
}
