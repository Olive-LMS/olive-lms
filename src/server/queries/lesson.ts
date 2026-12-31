import { and, asc, eq } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { courses, files, lessonBlocks, lessons, notes, transcriptCues, units } from '@/db/schema'
import type { LessonBlockContent, LessonKind } from '@/fixtures/types'
import { remainingSeconds } from '@/server/derive/lesson-progress'
import { courseStanding, isEnrolled } from './enrollment'
import { formatCueTime } from '@/lib/format'
import type { FileView } from '@/lib/files'
import { courseHref, lessonHref } from '@/lib/routes'

export type StepperStep = {
  id: string
  label: string
  kind: LessonKind
  status: 'complete' | 'current' | 'upcoming'
}

export type CueView = { id: string; atSeconds: number; timeLabel: string; text: string }
export type NoteView = {
  id: string
  /** Null, with its label, on a note about the lesson as a whole. */
  atSeconds: number | null
  timeLabel: string | null
  body: string
}
export type BlockView = { id: string } & (
  | Exclude<LessonBlockContent, { fileId: string }>
  // What storage knows about the file, in place of its bare id.
  | (Omit<Extract<LessonBlockContent, { kind: 'image' }>, 'fileId'> & { file: FileView })
  | (Omit<Extract<LessonBlockContent, { kind: 'file' }>, 'fileId'> & { file: FileView })
)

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
  /** The lesson after this one in the unit, if there is one. */
  nextHref: string | null
  /** What the lesson is made of. Has one video at most. */
  blocks: BlockView[]
  steps: StepperStep[]
  transcript: CueView[]
  notes: NoteView[]
}

/**
 * One lesson's screen: the course and unit it lives under, the unit's
 * stepper, its material and transcript, and the learner's own notes.
 *
 * Takes every segment of the route — course, unit, and lesson id — rather
 * than the lesson id alone. A lesson id is unique by itself, so a signature
 * that only accepted it would happily render a real lesson underneath
 * whatever course and unit the caller passed, including ones it does not
 * belong to. That page would look internally consistent and be completely
 * wrong — exactly what a hand-edited or stale URL produces. The lookup joins
 * the lesson to its unit and the unit to its course and requires all three
 * ids, so any mismatch finds no row and returns `null` instead of a page that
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
  if (!(await isEnrolled(userId, courseId))) return null

  const db = getDb()
  const [found] = await db
    .select({ course: courses, unit: units, lesson: lessons })
    .from(lessons)
    .innerJoin(units, eq(units.id, lessons.unitId))
    .innerJoin(courses, eq(courses.id, units.courseId))
    .where(and(eq(lessons.id, lessonId), eq(units.id, unitId), eq(courses.id, courseId)))
  if (!found) return null
  const { course, unit, lesson } = found

  // A syntactically valid route through a locked unit is still not one the
  // learner is allowed to see: `unit`, `lesson`, and `course` above only
  // prove the three ids agree with each other, not that release has actually
  // opened this unit yet. The same `now` that gates the journey stepper gates
  // the lesson screen behind it.
  const standing = await courseStanding(course.id, userId, now)
  const { states, progress: myProgress } = standing
  if (states[unit.id] === 'locked') return null

  const unitLessons = standing.lessons.filter((l) => l.unitId === unit.id)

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

  // Notes are filtered by owner as well as by lesson. The enrollment gate does
  // not cover this: two learners in the same course both pass it and then read
  // the same lesson, so the owner check is the only thing keeping one
  // learner's private notes off the other's screen.
  const [blocks, cueRows, noteRows] = await Promise.all([
    getBlocks(lesson.id),
    db
      .select()
      .from(transcriptCues)
      .where(eq(transcriptCues.lessonId, lesson.id))
      .orderBy(asc(transcriptCues.atSeconds), asc(transcriptCues.id)),
    db
      .select()
      .from(notes)
      .where(and(eq(notes.lessonId, lesson.id), eq(notes.userId, userId)))
      .orderBy(asc(notes.atSeconds), asc(notes.id)),
  ])

  const transcript: CueView[] = cueRows.map((cue) => ({
    id: cue.id,
    atSeconds: cue.atSeconds,
    timeLabel: formatCueTime(cue.atSeconds),
    text: cue.text,
  }))
  const myNotes: NoteView[] = noteRows.map((note) => ({
    id: note.id,
    atSeconds: note.atSeconds,
    timeLabel: note.atSeconds === null ? null : formatCueTime(note.atSeconds),
    body: note.body,
  }))

  const next = unitLessons[unitLessons.findIndex((l) => l.id === lesson.id) + 1]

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
    nextHref: next ? lessonHref(course.id, unit.id, next.id) : null,
    blocks,
    steps,
    transcript,
    notes: myNotes,
  }
}

/** A lesson's material, in order. Not gated: the caller has decided who is reading. */
export async function getBlocks(lessonId: string): Promise<(BlockView & { version: number })[]> {
  const rows = await getDb()
    .select({ block: lessonBlocks, file: { id: files.id, name: files.name, size: files.size } })
    .from(lessonBlocks)
    .leftJoin(files, eq(files.id, lessonBlocks.fileId))
    .where(eq(lessonBlocks.lessonId, lessonId))
    .orderBy(asc(lessonBlocks.ordinal), asc(lessonBlocks.id))
  return rows.map(
    ({ block: { id, kind, data, version }, file }) =>
      // `kind`, `data` and the file are written together, from one checked value.
      ({ id, kind, data, version, ...(file && { file }) }) as BlockView & { version: number },
  )
}
