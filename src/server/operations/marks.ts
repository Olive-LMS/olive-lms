import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type Database } from '@/db/client'
import { enrollments, gradeItems, grades, users } from '@/db/schema'
import { taughtCourse } from '@/server/queries/taught-courses'
import {
  invalid,
  NOT_IN_COURSE,
  ok,
  refused,
  type Actor,
  type MessageKey,
  type Result,
} from './operation'

export type Mark = typeof grades.$inferSelect

/** One student's mark for an item, before and after. Null is no mark. */
export type MarkChange = { userId: string; before: Mark | null; after: Mark | null }

/**
 * Any number, or null for no mark. Whether it is one the item allows is asked
 * once the student is known, so that a refusal can name them.
 */
const points = z
  .custom<number>(
    (value) => typeof value === 'number',
    'teaching.marks.notNumber' satisfies MessageKey,
  )
  .nullable()

const sheet = z.object({
  courseId: z.string(),
  itemId: z.string(),
  /** By student. Anyone left out keeps the mark they have. */
  marks: z.record(
    z.string(),
    z.object({
      points,
      feedback: z.string().trim(),
      /** What the actor was looking at when they decided. */
      was: z.object({ points, feedback: z.string() }),
    }),
  ),
})

/** A change that has passed every check, and is not written yet. */
type Wanted = {
  userId: string
  before: Mark | null
  next: { points: number; feedback: string } | null
}

/** Gives, changes or takes away one student's mark. Nothing else here writes one. */
async function writeMark(
  tx: Database,
  item: typeof gradeItems.$inferSelect,
  { userId, before, next }: Wanted,
  now: string,
): Promise<MarkChange> {
  if (next === null) {
    await tx.delete(grades).where(and(eq(grades.gradeItemId, item.id), eq(grades.userId, userId)))
    return { userId, before, after: null }
  }
  const values = { ...next, gradedAt: now }
  const [after] = await tx
    .insert(grades)
    .values({ orgId: item.orgId, userId, gradeItemId: item.id, ...values })
    .onConflictDoUpdate({ target: [grades.userId, grades.gradeItemId], set: values })
    .returning()
  return { userId, before, after: after! }
}

/**
 * Saves a whole class's marks for one item, or none of them, and answers with
 * each one that changed.
 *
 * Each mark comes with the one the actor was looking at. Only those that differ
 * are written, and one that somebody else has changed in the meantime stops the
 * save: the second person to save would otherwise undo the first one's marking
 * without either of them seeing it.
 */
export async function saveMarks(
  actor: Actor,
  input: z.input<typeof sheet>,
  now: string,
): Promise<Result<MarkChange[]>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = sheet.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { itemId, marks } = parsed.data

  return getDb().transaction(async (tx): Promise<Result<MarkChange[]>> => {
    const [item] = await tx
      .select()
      .from(gradeItems)
      .where(and(eq(gradeItems.id, itemId), eq(gradeItems.courseId, course.id)))
      .for('update')
    if (!item) return refused(NOT_IN_COURSE)

    const students = await tx
      .select({ id: users.id, name: users.name })
      .from(enrollments)
      .innerJoin(users, eq(users.id, enrollments.userId))
      .where(and(eq(enrollments.courseId, course.id), eq(enrollments.role, 'student')))
    const existing = new Map(
      (await tx.select().from(grades).where(eq(grades.gradeItemId, item.id))).map((mark) => [
        mark.userId,
        mark,
      ]),
    )

    const wanted: Wanted[] = []
    for (const student of students) {
      const given = marks[student.id]
      // Enrolled after the actor looked, so the input says nothing about them.
      if (!given) continue
      const { points, feedback, was } = given
      if (points === was.points && feedback === was.feedback) continue

      const before = existing.get(student.id) ?? null
      if (was.points !== (before?.points ?? null) || was.feedback !== (before?.feedback ?? '')) {
        const message = 'teaching.marks.changed' satisfies MessageKey
        return refused({ code: 'conflict', message, values: { name: student.name } })
      }
      if (points === null) {
        if (feedback !== '') {
          const message = 'teaching.marks.feedbackAlone' satisfies MessageKey
          return refused({ code: 'invalid', message, values: { name: student.name } })
        }
        wanted.push({ userId: student.id, before, next: null })
        continue
      }
      // Written so that NaN, which is neither more nor less, is refused too.
      if (!(points >= 0 && points <= item.pointsPossible)) {
        const message = 'teaching.marks.outOfRange' satisfies MessageKey
        return refused({
          code: 'invalid',
          message,
          values: { name: student.name, possible: item.pointsPossible },
        })
      }
      if (feedback.length > 2000) {
        const message = 'teaching.marks.feedbackTooLong' satisfies MessageKey
        return refused({ code: 'invalid', message, values: { name: student.name } })
      }
      wanted.push({ userId: student.id, before, next: { points, feedback } })
    }
    if (wanted.length === 0)
      return refused({ code: 'conflict', message: 'teaching.marks.unchanged' satisfies MessageKey })

    const changes: MarkChange[] = []
    for (const change of wanted) changes.push(await writeMark(tx, item, change, now))
    return ok(changes)
  })
}
