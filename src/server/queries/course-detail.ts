import { and, asc, desc, eq, ne } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { activityEvents, courses, users } from '@/db/schema'
import type { Lesson, LessonProgress } from '@/fixtures/types'
import { deriveCourseProgress } from '@/server/derive/course-progress'
import type { UnitState } from '@/server/derive/unit-state'
import { computeCourseGrade } from '@/server/grading/compute'
import { assessmentFor } from './assessment'
import { courseStanding, isEnrolled } from './enrollment'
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

/** How many rows each side list shows. */
const FEED_LIMIT = 10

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
 */
export async function getCourseDetail(
  userId: string,
  courseId: string,
  now: string,
): Promise<CourseDetailView | null> {
  if (!(await isEnrolled(userId, courseId))) return null
  const db = getDb()
  const [course] = await db.select().from(courses).where(eq(courses.id, courseId))
  if (!course) return null

  const {
    units: courseUnits,
    lessons: courseLessons,
    states,
    progress: myProgress,
  } = await courseStanding(course.id, userId, now)
  const progressByLesson = new Map(myProgress.map((p) => [p.lessonId, p]))

  // `detail` drives the inline card the design inserts beneath the unit the
  // learner is currently working through, so it is non-null only for the
  // `current` unit — never `done`, `available`, or `locked` — and its href
  // points at that unit's first incomplete lesson, not its first lesson.
  const journeyUnits: JourneyUnit[] = courseUnits.map((unit) => {
    const state = states[unit.id]!
    let detail: JourneyUnit['detail'] = null

    if (state === 'current') {
      const unitLessons = courseLessons.filter((l) => l.unitId === unit.id)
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

  const { categories, items, grades, scheme } = await assessmentFor(course, userId)
  const gradeResult = computeCourseGrade(categories, items, grades, scheme)
  // `computeCourseGrade` returns an unrounded percent by design — callers
  // round for display, so that happens here rather than inside it.
  const grade = gradeResult
    ? { percent: Math.round(gradeResult.percent), letter: gradeResult.letter }
    : null

  // Team activity is the learner's own, across every course rather than this
  // one, so `userId` is the only thing scoping the list to one person. The
  // inner join drops an event whose actor's account is gone, rather than
  // showing it without a name.
  const teamworkRows = await db
    .select({ event: activityEvents, actorName: users.name })
    .from(activityEvents)
    .innerJoin(users, eq(users.id, activityEvents.actorId))
    .where(and(eq(activityEvents.userId, userId), eq(activityEvents.kind, 'teamwork')))
    .orderBy(desc(activityEvents.occurredAt), asc(activityEvents.id))
    .limit(FEED_LIMIT)
  const teamwork: TeamworkView[] = teamworkRows.map(({ event, actorName }) => ({
    id: event.id,
    body: event.body,
    agoLabel: formatRelative(event.occurredAt, now),
    actorName,
  }))

  // This course's own feed for this learner, without the teamwork rows
  // already shown above.
  const updateRows = await db
    .select()
    .from(activityEvents)
    .where(
      and(
        eq(activityEvents.userId, userId),
        eq(activityEvents.courseId, course.id),
        ne(activityEvents.kind, 'teamwork'),
      ),
    )
    .orderBy(desc(activityEvents.occurredAt), asc(activityEvents.id))
    .limit(FEED_LIMIT)
  const updates: ActivityRowView[] = updateRows.map((event) => ({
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
