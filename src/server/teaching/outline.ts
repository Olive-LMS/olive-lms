import { and, asc, eq } from 'drizzle-orm'
import { getDb, type Database } from '@/db/client'
import { courses, lessonBlocks, lessons, units } from '@/db/schema'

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

/** The ids in their new order with one moved a place, or null when it is already at that end. */
export function moved(ids: string[], id: string, direction: string): string[] | null {
  const from = ids.indexOf(id)
  const to = direction === 'up' ? from - 1 : from + 1
  if (from < 0 || to < 0 || to >= ids.length) return null
  const next = [...ids]
  next.splice(from, 1)
  next.splice(to, 0, id)
  return next
}

/** Numbers siblings 1, 2, 3… in the order given: a unit's and a lesson's are shown. */
export async function number(
  tx: Database,
  table: typeof units | typeof lessons | typeof lessonBlocks,
  ids: string[],
) {
  for (const [index, id] of ids.entries()) {
    await tx
      .update(table)
      .set({ ordinal: index + 1 })
      .where(eq(table.id, id))
  }
}

/** The lesson, provided it is in this course. */
export async function lessonIn(tx: Database, courseId: string, lessonId: string) {
  const [row] = await tx
    .select({ lesson: lessons })
    .from(lessons)
    .innerJoin(units, eq(units.id, lessons.unitId))
    .where(and(eq(lessons.id, lessonId), eq(units.courseId, courseId)))
  return row?.lesson
}

export const GONE = 'That is no longer in this course. Reload the page.'
