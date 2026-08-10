import { courses, terms } from '@/fixtures/catalog'
import { activityEvents, calendarEvents } from '@/fixtures/activity'
import { lessons, units } from '@/fixtures/content'
import { lessonProgress } from '@/fixtures/progress'
import type {
  ActivityKind,
  CalendarEvent,
  Course,
  Lesson,
  LessonKind,
  LessonProgress,
  Unit,
} from '@/fixtures/types'
import { deriveLessonProgress } from '@/server/derive/lesson-progress'
import { enrolledCourseIds as getEnrolledCourseIds } from './enrollment'
import { formatDurationLabel, formatEventTime, formatRelative, formatWeekLabel } from '@/lib/format'
import { courseHref, lessonHref } from '@/lib/routes'

export type DashboardLesson = {
  id: string
  href: string
  ordinal: number
  title: string
  scheduledLabel: string
  durationLabel: string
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
  agoLabel: string
  kind: ActivityKind
  href: string
}

export type ContinueView = {
  href: string
  courseName: string
  lessonTitle: string
  lessonLabel: string
  progress: number
}

export type DashboardView = {
  weekLabel: string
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

function lessonStatus(progress: LessonProgress | undefined): DashboardLesson['status'] {
  if (progress?.completedAt != null) return 'complete'
  if (progress && progress.positionSeconds > 0) return 'in-progress'
  return 'available'
}

/** The term the learner's enrolled courses belong to, falling back to the first known term. */
function resolveTerm(enrolledCourseIds: ReadonlySet<string>) {
  const course = courses.find((c) => enrolledCourseIds.has(c.id))
  return terms.find((t) => t.id === course?.termId) ?? terms[0]!
}

/**
 * The learner's most recently touched incomplete lesson.
 *
 * `LessonProgress` carries no last-updated timestamp, so "most recently
 * touched" is approximated here by how far into the lesson the position has
 * gotten. The current fixture set has exactly one lesson that is started but
 * not complete for any learner, so this tie-break never actually decides
 * between two candidates yet — a real "updated at" column replaces it once
 * the database lands, and the tie-break here exists so the function has
 * defined behaviour once a fixture adds a second one.
 */
function buildContinueLesson(
  myProgress: readonly LessonProgress[],
  lessonById: Map<string, Lesson>,
  unitById: Map<string, Unit>,
  courseById: Map<string, Course>,
): ContinueView | null {
  const started = myProgress.filter((p) => p.completedAt == null && p.positionSeconds > 0)

  let best: { lesson: Lesson; progress: number } | null = null
  for (const progressRow of started) {
    const lesson = lessonById.get(progressRow.lessonId)
    if (!lesson) continue
    const progress = deriveLessonProgress(lesson, progressRow)
    if (!best || progress > best.progress) best = { lesson, progress }
  }
  if (!best) return null

  const unit = unitById.get(best.lesson.unitId)
  const course = unit && courseById.get(unit.courseId)
  if (!unit || !course) return null

  return {
    href: lessonHref(course.id, unit.id, best.lesson.id),
    courseName: course.name,
    lessonTitle: best.lesson.title,
    lessonLabel: `Lesson ${best.lesson.ordinal} · ${formatDurationLabel(best.lesson.durationSeconds)}`,
    progress: best.progress,
  }
}

/**
 * The weekly schedule and recent activity behind one learner's dashboard.
 *
 * Async even though every fixture read inside it is synchronous: this
 * function's body is the seam a real database call replaces later, and only
 * a promise-returning signature lets that replacement happen without
 * changing whatever calls `getDashboard`.
 */
export async function getDashboard(userId: string, now: string): Promise<DashboardView> {
  const enrolledCourseIds = getEnrolledCourseIds(userId)
  const myProgress = lessonProgress.filter((p) => p.userId === userId)
  const progressByLesson = new Map(myProgress.map((p) => [p.lessonId, p]))
  const lessonById = new Map(lessons.map((l) => [l.id, l]))
  const unitById = new Map(units.map((u) => [u.id, u]))
  const courseById = new Map(courses.map((c) => [c.id, c]))

  const { start, end } = currentWeekWindow(now)
  const isScheduledThisWeek = (
    event: CalendarEvent,
  ): event is CalendarEvent & { unitId: string; lessonId: string } => {
    if (event.unitId == null || event.lessonId == null) return false
    if (!enrolledCourseIds.has(event.courseId)) return false
    const startsAtMs = Date.parse(event.startsAt)
    return startsAtMs >= start && startsAtMs < end
  }

  const eventsByUnit = new Map<string, (CalendarEvent & { unitId: string; lessonId: string })[]>()
  for (const event of calendarEvents) {
    if (!isScheduledThisWeek(event)) continue
    const list = eventsByUnit.get(event.unitId)
    if (list) list.push(event)
    else eventsByUnit.set(event.unitId, [event])
  }

  // One column per unit with events this week, earliest-scheduled unit first;
  // lessons within a column follow their scheduled order.
  const groups = [...eventsByUnit.entries()]
    .map(([unitId, events]) => ({
      unitId,
      events: events.slice().sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
    }))
    .sort((a, b) => Date.parse(a.events[0]!.startsAt) - Date.parse(b.events[0]!.startsAt))

  const columns: DashboardColumn[] = []
  for (const { unitId, events } of groups) {
    const unit = unitById.get(unitId)
    const course = unit && courseById.get(unit.courseId)
    if (!unit || !course) continue

    const columnLessons: DashboardLesson[] = []
    for (const event of events) {
      const lesson = lessonById.get(event.lessonId)
      if (!lesson) continue
      const progress = progressByLesson.get(lesson.id)
      columnLessons.push({
        id: lesson.id,
        href: lessonHref(course.id, unit.id, lesson.id),
        ordinal: lesson.ordinal,
        title: lesson.title,
        scheduledLabel: formatEventTime(event.startsAt),
        durationLabel: formatDurationLabel(lesson.durationSeconds),
        status: lessonStatus(progress),
        progress: deriveLessonProgress(lesson, progress),
        kind: lesson.kind,
      })
    }

    columns.push({
      unitId: unit.id,
      unitTitle: unit.title,
      courseId: course.id,
      courseCode: course.code,
      lessons: columnLessons,
      moreHref: courseHref(course.id),
    })
  }

  const activity: ActivityRowView[] = activityEvents
    .filter((event) => event.userId === userId)
    .slice()
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
    .map((event) => ({
      id: event.id,
      body: event.body,
      agoLabel: formatRelative(event.occurredAt, now),
      kind: event.kind,
      // Every activity row opens the same notifications list in the design,
      // regardless of what the row is about.
      href: '/notifications',
    }))

  const continueLesson = buildContinueLesson(myProgress, lessonById, unitById, courseById)
  const term = resolveTerm(enrolledCourseIds)

  return {
    weekLabel: formatWeekLabel(term.startsOn, now),
    columns,
    activity,
    continueLesson,
  }
}
