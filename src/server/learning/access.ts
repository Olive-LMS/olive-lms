import { eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { getDb } from '@/db/client'
import { assignments, gradeItems, lessons, units } from '@/db/schema'
import type { GradeItem } from '@/fixtures/types'
import { requireUser, type CurrentUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { courseStanding, isEnrolled } from '@/server/queries/enrollment'

type OpenLesson = typeof lessons.$inferSelect

/** The lesson, if this person could open it right now, which `getLesson` decides the same way. */
export async function openLesson(
  user: Pick<CurrentUser, 'id'>,
  lessonId: string,
): Promise<OpenLesson | null> {
  const [found] = await getDb()
    .select({ lesson: lessons, courseId: units.courseId })
    .from(lessons)
    .innerJoin(units, eq(units.id, lessons.unitId))
    .where(eq(lessons.id, lessonId))
  if (!found || !(await isEnrolled(user.id, found.courseId))) return null
  const { states } = await courseStanding(found.courseId, user.id, requestNow())
  return states[found.lesson.unitId] === 'locked' ? null : found.lesson
}

/**
 * The gate every action on a lesson opens with. A lesson someone could not
 * open answers as one that does not exist.
 */
export async function requireOpenLesson(
  lessonId: FormDataEntryValue | null,
): Promise<{ user: CurrentUser; lesson: OpenLesson }> {
  const user = await requireUser()
  const lesson = await openLesson(user, String(lessonId))
  return lesson ? { user, lesson } : notFound()
}

export type OpenAssignment = typeof assignments.$inferSelect & { item: GradeItem }

/** The gate for handing work in: an assignment in a course this person can open. */
export async function requireOpenAssignment(
  itemId: FormDataEntryValue | null,
): Promise<{ user: CurrentUser; assignment: OpenAssignment }> {
  const user = await requireUser()
  const [found] = await getDb()
    .select({ assignment: assignments, item: gradeItems })
    .from(assignments)
    .innerJoin(gradeItems, eq(gradeItems.id, assignments.gradeItemId))
    .where(eq(assignments.gradeItemId, String(itemId)))
  if (!found || !(await isEnrolled(user.id, found.item.courseId))) notFound()
  return { user, assignment: { ...found.assignment, item: found.item } }
}
