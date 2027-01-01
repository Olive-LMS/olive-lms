import { and, asc, desc, eq, gt, gte, inArray, isNull, lt } from 'drizzle-orm'
import { getDb } from '@/db/client'
import {
  activityEvents,
  calendarEvents,
  courses,
  enrollments,
  lessonProgress,
  lessons,
  units,
} from '@/db/schema'
import type { ActivityKind, LessonKind, LessonProgress } from '@/fixtures/types'
import { deriveLessonProgress } from '@/server/derive/lesson-progress'
import { enrolledCourses, isOpen } from './enrollment'
import { currentTerm, isWithin } from './terms'
import { formatDateSpan, formatEventTime, timeSince, weekOfTerm, type Ago } from '@/lib/format'
import { courseHref, lessonHref } from '@/lib/routes'

export type DashboardLesson = {
  id: string
  href: string
  ordinal: number
  title: string
  scheduledLabel: string
  durationSeconds: number
  status: 'complete' | 'in-progress' | 'available'
  progress: number
  kind: LessonKind
}

export type DashboardColumn = {
  unitId: string
  unitTitle: string
  courseId: string
  courseCode: string
  lessons: DashboardLesson[]
  moreHref: string
}

export type ActivityRowView = {
  id: string
  body: string
  ago: Ago
  kind: ActivityKind
  href: string
}

export type ContinueView = {
  href: string
  courseName: string
  lessonTitle: string
  ordinal: number
  durationSeconds: number
  progress: number
}

export type DashboardView = {
  /** `number` is which week of the term it is, or null outside one. */
  week: { number: number | null; dates: string }
  columns: DashboardColumn[]
  activity: ActivityRowView[]
  continueLesson: ContinueView | null
}

const DAY_MS = 24 * 60 * 60 * 1000

/** The Monday–Sunday window (UTC) containing `now`, as `[start, end)` epoch ms. */
function currentWeekWindow(now: string): { start: number; end: number } {
  const current = new Date(now)
  const dayOfWeek = current.getUTCDay() // 0 = Sunday .. 6 = Saturday
  const daysSinceMonday = (dayOfWeek + 6) % 7
  const start =
    Date.UTC(current.getUTCFullYear(), current.getUTCMonth(), current.getUTCDate()) -
    daysSinceMonday * DAY_MS
  return { start, end: start + 7 * DAY_MS }
}

function lessonStatus(progress: LessonProgress | null): DashboardLesson['status'] {
  if (progress?.completedAt != null) return 'complete'
  if (progress && progress.positionSeconds > 0) return 'in-progress'
  return 'available'
}

/** How many rows the activity card shows. */
const FEED_LIMIT = 10

/** The lesson the learner was last partway through, in a course they are still enrolled in. */
async function findContinueLesson(userId: string): Promise<ContinueView | null> {
  const [row] = await getDb()
    .select({ progress: lessonProgress, lesson: lessons, unit: units, course: courses })
    .from(lessonProgress)
    .innerJoin(lessons, eq(lessons.id, lessonProgress.lessonId))
    .innerJoin(units, eq(units.id, lessons.unitId))
    .innerJoin(courses, eq(courses.id, units.courseId))
    .innerJoin(
      enrollments,
      and(eq(enrollments.courseId, courses.id), eq(enrollments.userId, lessonProgress.userId)),
    )
    .where(
      and(
        eq(lessonProgress.userId, userId),
        isNull(lessonProgress.completedAt),
        gt(lessonProgress.positionSeconds, 0),
        isOpen,
      ),
    )
    .orderBy(desc(lessonProgress.updatedAt), asc(lessonProgress.id))
    .limit(1)
  if (!row) return null

  const { progress, lesson, unit, course } = row
  return {
    href: lessonHref(course.id, unit.id, lesson.id),
    courseName: course.name,
    lessonTitle: lesson.title,
    ordinal: lesson.ordinal,
    durationSeconds: lesson.durationSeconds,
    progress: deriveLessonProgress(lesson, progress),
  }
}

/**
 * One column per unit with a lesson scheduled this week. Rows arrive in
 * scheduled order, so columns appear earliest first and lessons within one
 * follow their own schedule.
 */
async function findWeekColumns(
  userId: string,
  courseIds: readonly string[],
  now: string,
): Promise<DashboardColumn[]> {
  const { start, end } = currentWeekWindow(now)
  const rows = await getDb()
    .select({
      startsAt: calendarEvents.startsAt,
      lesson: lessons,
      unit: units,
      course: courses,
      progress: lessonProgress,
    })
    .from(calendarEvents)
    .innerJoin(lessons, eq(lessons.id, calendarEvents.lessonId))
    .innerJoin(units, eq(units.id, calendarEvents.unitId))
    .innerJoin(courses, eq(courses.id, units.courseId))
    .leftJoin(
      lessonProgress,
      and(eq(lessonProgress.lessonId, lessons.id), eq(lessonProgress.userId, userId)),
    )
    .where(
      and(
        inArray(calendarEvents.courseId, [...courseIds]),
        gte(calendarEvents.startsAt, new Date(start).toISOString()),
        lt(calendarEvents.startsAt, new Date(end).toISOString()),
      ),
    )
    .orderBy(asc(calendarEvents.startsAt), asc(calendarEvents.id))

  const columns = new Map<string, DashboardColumn>()
  for (const { startsAt, lesson, unit, course, progress } of rows) {
    let column = columns.get(unit.id)
    if (!column) {
      column = {
        unitId: unit.id,
        unitTitle: unit.title,
        courseId: course.id,
        courseCode: course.code,
        lessons: [],
        moreHref: courseHref(course.id),
      }
      columns.set(unit.id, column)
    }
    column.lessons.push({
      id: lesson.id,
      href: lessonHref(course.id, unit.id, lesson.id),
      ordinal: lesson.ordinal,
      title: lesson.title,
      scheduledLabel: formatEventTime(startsAt),
      durationSeconds: lesson.durationSeconds,
      status: lessonStatus(progress),
      progress: deriveLessonProgress(lesson, progress ?? undefined),
      kind: lesson.kind,
    })
  }
  return [...columns.values()]
}

/** The weekly schedule and recent activity behind one learner's dashboard. */
export async function getDashboard(userId: string, now: string): Promise<DashboardView> {
  const enrolled = await enrolledCourses(userId)
  const [columns, activity, continueLesson, term] = await Promise.all([
    findWeekColumns(
      userId,
      enrolled.map((c) => c.id),
      now,
    ),
    getDb()
      .select()
      .from(activityEvents)
      .where(eq(activityEvents.userId, userId))
      .orderBy(desc(activityEvents.occurredAt), asc(activityEvents.id))
      .limit(FEED_LIMIT),
    findContinueLesson(userId),
    currentTerm(enrolled, now),
  ])

  // Outside a term there is no week number to give: counting on from the last
  // one would head the summer break "Week 24".
  const { start, end } = currentWeekWindow(now)
  const week =
    term && isWithin(term, now)
      ? weekOfTerm(term.startsOn, now)
      : { number: null, dates: formatDateSpan(start, end - DAY_MS) }

  return {
    week,
    columns,
    activity: activity.map((event) => ({
      id: event.id,
      body: event.body,
      ago: timeSince(event.occurredAt, now),
      kind: event.kind,
      // Every activity row opens the same notifications list in the design,
      // regardless of what the row is about.
      href: '/notifications',
    })),
    continueLesson,
  }
}
