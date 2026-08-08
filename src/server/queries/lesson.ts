import { courses, enrollments } from '@/fixtures/catalog'
import { lessons, transcriptCues, units } from '@/fixtures/content'
import { lessonProgress, notes } from '@/fixtures/progress'
import type { LessonKind } from '@/fixtures/types'
import { remainingSeconds } from '@/server/derive/lesson-progress'
import { deriveUnitStates } from '@/server/derive/unit-state'
import { formatCueTime } from '@/lib/format'
import { courseHref } from '@/lib/routes'

export type StepperStep = {
  id: string
  label: string
  kind: LessonKind
  status: 'complete' | 'current' | 'upcoming'
}

export type CueView = { id: string; atSeconds: number; timeLabel: string; text: string }
export type NoteView = { id: string; atSeconds: number; timeLabel: string; body: string }

export type LessonView = {
  id: string
  title: string
  subtitle: string
  ordinal: number
  courseId: string
  courseCode: string
  courseName: string
  courseHref: string
  unitId: string
  unitTitle: string
  durationSeconds: number
  positionSeconds: number
  remainingSeconds: number
  completed: boolean
  steps: StepperStep[]
  transcript: CueView[]
  notes: NoteView[]
}

/**
 * One lesson's player screen: the course and unit it lives under, the
 * unit's stepper, its transcript, and the learner's own notes.
 *
 * Takes every segment of the route — course, unit, and lesson id — rather
 * than the lesson id alone. A lesson id is unique by itself, so a signature
 * that only accepted it would happily render a real lesson underneath
 * whatever course and unit the caller passed, including ones it does not
 * belong to. That page would look internally consistent and be completely
 * wrong — exactly what a hand-edited or stale URL produces. Each segment is
 * checked against the one above it (the lesson against the unit, the unit
 * against the course) and any mismatch returns `null` instead of a page that
 * lies about where it is.
 *
 * Those checks only prove the three ids agree with each other, which is a
 * different question from whether this learner may read them. Enrollment is
 * the check that answers that one, and it is the same gate `getCourseList`
 * and `getCourseDetail` apply — without it, a learner refused the course's
 * own journey screen could still open every lesson underneath it by URL, and
 * read the whole unit's lesson titles out of the stepper on the way past.
 */
export async function getLesson(
  userId: string,
  courseId: string,
  unitId: string,
  lessonId: string,
  now: string,
): Promise<LessonView | null> {
  const course = courses.find((c) => c.id === courseId)
  if (!course) return null

  if (!enrollments.some((e) => e.userId === userId && e.courseId === course.id)) return null

  const unit = units.find((u) => u.id === unitId)
  if (!unit || unit.courseId !== course.id) return null

  const lesson = lessons.find((l) => l.id === lessonId)
  if (!lesson || lesson.unitId !== unit.id) return null

  const myProgress = lessonProgress.filter((p) => p.userId === userId)

  // A syntactically valid route through a locked unit is still not one the
  // learner is allowed to see: `unit`, `lesson`, and `course` above only
  // prove the three ids agree with each other, not that release has actually
  // opened this unit yet. The same `now` that gates the journey stepper gates
  // the lesson screen behind it.
  const courseUnits = units.filter((u) => u.courseId === course.id)
  const courseUnitIds = new Set(courseUnits.map((u) => u.id))
  const courseLessons = lessons.filter((l) => courseUnitIds.has(l.unitId))
  const unitStates = deriveUnitStates(courseUnits, courseLessons, myProgress, now)
  if (unitStates[unit.id] === 'locked') return null

  const unitLessons = lessons
    .filter((l) => l.unitId === unit.id)
    .slice()
    .sort((a, b) => a.ordinal - b.ordinal)

  const progressByLesson = new Map(myProgress.map((p) => [p.lessonId, p]))
  const progress = progressByLesson.get(lesson.id)

  const steps: StepperStep[] = unitLessons.map((l) => ({
    id: l.id,
    label: l.title,
    kind: l.kind,
    status:
      l.id === lesson.id
        ? 'current'
        : progressByLesson.get(l.id)?.completedAt != null
          ? 'complete'
          : 'upcoming',
  }))

  const transcript: CueView[] = transcriptCues
    .filter((cue) => cue.lessonId === lesson.id)
    .slice()
    .sort((a, b) => a.atSeconds - b.atSeconds)
    .map((cue) => ({
      id: cue.id,
      atSeconds: cue.atSeconds,
      timeLabel: formatCueTime(cue.atSeconds),
      text: cue.text,
    }))

  // Notes are per-learner data, so they are filtered by userId as well as by
  // lessonId — the same guard `getDashboard` applies to activityEvents. The
  // enrollment gate above does not cover this: two learners enrolled in the
  // same course both resolve past it and then read the same lesson, so the
  // owner check is the only thing standing between one learner's private
  // notes and the other's screen. `notes` carries a row belonging to another
  // learner on this very lesson so that stays provable rather than incidental.
  const myNotes: NoteView[] = notes
    .filter((note) => note.lessonId === lesson.id && note.userId === userId)
    .slice()
    .sort((a, b) => a.atSeconds - b.atSeconds)
    .map((note) => ({
      id: note.id,
      atSeconds: note.atSeconds,
      timeLabel: formatCueTime(note.atSeconds),
      body: note.body,
    }))

  return {
    id: lesson.id,
    title: lesson.title,
    subtitle: lesson.subtitle,
    ordinal: lesson.ordinal,
    courseId: course.id,
    courseCode: course.code,
    courseName: course.name,
    courseHref: courseHref(course.id),
    unitId: unit.id,
    unitTitle: unit.title,
    durationSeconds: lesson.durationSeconds,
    positionSeconds: progress?.positionSeconds ?? 0,
    // The unit's remaining time, not the lesson's: this lesson's own
    // unwatched remainder plus every later lesson in the same unit still
    // open. `remainingSeconds` already skips anything with a `completedAt`
    // and subtracts whatever position is on record from what is left open,
    // so handing it the whole unit produces exactly that figure.
    remainingSeconds: remainingSeconds(unitLessons, myProgress),
    completed: progress?.completedAt != null,
    steps,
    transcript,
    notes: myNotes,
  }
}
