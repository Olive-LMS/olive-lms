import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type Database } from '@/db/client'
import { courses, lessonBlocks, lessonProgress, lessons, notes, units } from '@/db/schema'
import type { MessageKey } from './operation'

/**
 * What the operations on units, lessons and material share. Nothing in this
 * file is an operation: each of these trusts that the course it is given, or
 * what the id it is given is in, has been checked. `operations.test.ts` takes
 * every `export async function` for an operation, so none is written as one.
 */

export type Unit = typeof units.$inferSelect
export type Lesson = typeof lessons.$inferSelect

export const GONE = {
  code: 'not_found',
  message: 'outline.gone' satisfies MessageKey,
} as const

/**
 * Runs an edit to a course's outline while holding the course. Order is a
 * column on every sibling, so two edits at once could otherwise give two units
 * the same place, or join two release rules into a loop neither one made.
 */
export function editOutline<T>(courseId: string, edit: (tx: Database) => Promise<T>): Promise<T> {
  return getDb().transaction(async (tx) => {
    await tx.select({ id: courses.id }).from(courses).where(eq(courses.id, courseId)).for('update')
    return edit(tx)
  })
}

export const unitsOf = (tx: Database, courseId: string) =>
  tx
    .select()
    .from(units)
    .where(eq(units.courseId, courseId))
    .orderBy(asc(units.ordinal), asc(units.id))

export const lessonsOf = (tx: Database, unitId: string) =>
  tx
    .select()
    .from(lessons)
    .where(eq(lessons.unitId, unitId))
    .orderBy(asc(lessons.ordinal), asc(lessons.id))

/** Which way to move something among its siblings. */
export const direction = z.enum(['up', 'down'], 'outline.whichWay' satisfies MessageKey)

/** The ids in their new order with one moved a place, or null when it is already at that end. */
export function moved(
  ids: readonly string[],
  id: string,
  way: z.infer<typeof direction>,
): string[] | null {
  const from = ids.indexOf(id)
  const to = way === 'up' ? from - 1 : from + 1
  if (from < 0 || to < 0 || to >= ids.length) return null
  const next = [...ids]
  next.splice(from, 1)
  next.splice(to, 0, id)
  return next
}

/** Numbers siblings 1, 2, 3… in the order given: a unit's and a lesson's are shown. */
export const number = async (
  tx: Database,
  table: typeof units | typeof lessons | typeof lessonBlocks,
  ids: readonly string[],
): Promise<void> => {
  for (const [index, id] of ids.entries()) {
    await tx
      .update(table)
      .set({ ordinal: index + 1 })
      .where(eq(table.id, id))
  }
}

/** The lesson, provided it is in this course. */
export const lessonIn = async (
  tx: Database,
  courseId: string,
  lessonId: string,
): Promise<Lesson | undefined> => {
  const [row] = await tx
    .select({ lesson: lessons })
    .from(lessons)
    .innerJoin(units, eq(units.id, lessons.unitId))
    .where(and(eq(lessons.id, lessonId), eq(units.courseId, courseId)))
  return row?.lesson
}

/** Whether anyone has progress or notes in a lesson, which would be deleted with it. */
export const hasStudentWork = async (tx: Database, lessonId: string): Promise<boolean> => {
  const started = await tx.$count(lessonProgress, eq(lessonProgress.lessonId, lessonId))
  return started > 0 || (await tx.$count(notes, eq(notes.lessonId, lessonId))) > 0
}
