import { and, eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { getDb } from '@/db/client'
import { assignments, gradeItems } from '@/db/schema'
import type { GradeItem } from '@/fixtures/types'
import { requireUser, type CurrentUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { isEnrolled, openLesson, type OpenLesson } from '@/server/queries/enrollment'

/**
 * The gate an action on a lesson opens with, unless an operation decides. A
 * lesson someone could not open answers as one that does not exist.
 */
export async function requireOpenLesson(
  lessonId: FormDataEntryValue | null,
): Promise<{ user: CurrentUser; lesson: OpenLesson }> {
  const user = await requireUser()
  const lesson = await openLesson(user, String(lessonId), requestNow())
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
    .where(and(eq(assignments.gradeItemId, String(itemId)), eq(assignments.orgId, user.orgId)))
  if (!found || !(await isEnrolled(user.id, found.item.courseId))) notFound()
  return { user, assignment: { ...found.assignment, item: found.item } }
}
