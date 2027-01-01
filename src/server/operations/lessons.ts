import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { lessons } from '@/db/schema'
import { taughtCourse } from '@/server/queries/taught-courses'
import { invalid, ok, refused, type Actor, type MessageKey, type Result } from './operation'
import {
  direction,
  editOutline,
  GONE,
  hasStudentWork,
  lessonIn,
  lessonsOf,
  moved,
  number,
  unitsOf,
  type Lesson,
} from './outline'
import { requiredText } from './text'

const LENGTH = 'outline.lesson.length' satisfies MessageKey

/** Everything about a lesson but its material. */
const details = z.object({
  title: requiredText('outline.lesson.titleBlank', 'outline.lesson.titleTooLong'),
  subtitle: z
    .string()
    .trim()
    .max(200, 'outline.lesson.subtitleTooLong' satisfies MessageKey),
  kind: z.enum(
    ['video', 'reading', 'practice', 'quiz'],
    'outline.lesson.kind' satisfies MessageKey,
  ),
  durationSeconds: z
    .number(LENGTH)
    .int(LENGTH)
    .min(0, LENGTH)
    .max(24 * 60 * 60, 'outline.lesson.lengthTooLong' satisfies MessageKey),
  /** Whether it counts toward progress through the course. */
  required: z.boolean(),
})

export type LessonDetails = z.input<typeof details>

const newLesson = z.object({ courseId: z.string(), unitId: z.string(), details })

/** Adds a lesson at the end of a unit, in a course the actor teaches. */
export async function addLesson(
  actor: Actor,
  input: z.input<typeof newLesson>,
  now: string,
): Promise<Result<Lesson>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = newLesson.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { unitId } = parsed.data

  return editOutline(course.id, async (tx): Promise<Result<Lesson>> => {
    if (!(await unitsOf(tx, course.id)).some((u) => u.id === unitId)) return refused(GONE)
    const siblings = await lessonsOf(tx, unitId)
    const [lesson] = await tx
      .insert(lessons)
      .values({
        orgId: course.orgId,
        unitId,
        ordinal: (siblings.at(-1)?.ordinal ?? 0) + 1,
        ...parsed.data.details,
        createdAt: now,
      })
      .returning()
    return ok(lesson!)
  })
}

const changedLesson = z.object({ courseId: z.string(), lessonId: z.string(), details })

/** Changes a lesson's details, and neither its place nor its material. */
export async function updateLesson(
  actor: Actor,
  input: z.input<typeof changedLesson>,
  _now: string,
): Promise<Result<Lesson>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = changedLesson.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)

  return editOutline(course.id, async (tx): Promise<Result<Lesson>> => {
    const found = await lessonIn(tx, course.id, parsed.data.lessonId)
    if (!found) return refused(GONE)
    const [lesson] = await tx
      .update(lessons)
      .set(parsed.data.details)
      .where(eq(lessons.id, found.id))
      .returning()
    return ok(lesson!)
  })
}

const movedLesson = z.object({ courseId: z.string(), lessonId: z.string(), direction })

/** Moves a lesson one place up or down the unit it is in. */
export async function moveLesson(
  actor: Actor,
  input: z.input<typeof movedLesson>,
  _now: string,
): Promise<Result<Lesson>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = movedLesson.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)

  return editOutline(course.id, async (tx): Promise<Result<Lesson>> => {
    const lesson = await lessonIn(tx, course.id, parsed.data.lessonId)
    if (!lesson) return refused(GONE)
    const ids = (await lessonsOf(tx, lesson.unitId)).map((l) => l.id)
    const next = moved(ids, lesson.id, parsed.data.direction)
    if (!next)
      return refused({ code: 'conflict', message: 'outline.lesson.atTheEnd' satisfies MessageKey })
    await number(tx, lessons, next)
    return ok({ ...lesson, ordinal: next.indexOf(lesson.id) + 1 })
  })
}

/**
 * Deletes a lesson and its material, and answers with what it was. Refuses once
 * a student has progress or notes in it, which would be deleted with it.
 */
export async function deleteLesson(
  actor: Actor,
  input: { courseId: string; lessonId: string },
  _now: string,
): Promise<Result<Lesson>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })

  return editOutline(course.id, async (tx): Promise<Result<Lesson>> => {
    const lesson = await lessonIn(tx, course.id, input.lessonId)
    if (!lesson) return refused(GONE)
    if (await hasStudentWork(tx, lesson.id)) {
      return refused({ code: 'conflict', message: 'outline.lesson.workedOn' satisfies MessageKey })
    }
    await tx.delete(lessons).where(eq(lessons.id, lesson.id))
    await number(
      tx,
      lessons,
      (await lessonsOf(tx, lesson.unitId)).map((l) => l.id),
    )
    return ok(lesson)
  })
}
