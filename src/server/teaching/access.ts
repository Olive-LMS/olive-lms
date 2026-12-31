import { and, asc, eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { getDb } from '@/db/client'
import { courses, enrollments } from '@/db/schema'
import { requireRole, type CurrentUser } from '@/server/auth/current-user'

export type TaughtCourse = typeof courses.$inferSelect

/**
 * The courses someone may run: an administrator, every course in their
 * institution; anyone else, the ones they are an instructor of.
 */
export async function taughtCourses(
  user: Pick<CurrentUser, 'id' | 'orgId' | 'role'>,
): Promise<TaughtCourse[]> {
  const db = getDb()
  const order = [asc(courses.catalogOrder), asc(courses.code), asc(courses.id)]
  if (user.role === 'admin') {
    return db
      .select()
      .from(courses)
      .where(eq(courses.orgId, user.orgId))
      .orderBy(...order)
  }
  const rows = await db
    .select({ course: courses })
    .from(courses)
    .innerJoin(enrollments, eq(enrollments.courseId, courses.id))
    .where(and(eq(enrollments.userId, user.id), eq(enrollments.role, 'instructor')))
    .orderBy(...order)
  return rows.map((row) => row.course)
}

/**
 * The gate every action on a course opens with. A course someone does not
 * teach answers as one that does not exist.
 */
export async function requireTaughtCourse(
  courseId: FormDataEntryValue | null,
): Promise<{ user: CurrentUser; course: TaughtCourse }> {
  const user = await requireRole('educator', 'admin')
  const course = (await taughtCourses(user)).find((c) => c.id === courseId)
  return course ? { user, course } : notFound()
}

/** The course a teaching screen is showing: the one its URL names, or else the first. */
export function chosenCourse(
  taught: readonly TaughtCourse[],
  courseId: string | undefined,
): TaughtCourse | null {
  if (courseId === undefined) return taught[0] ?? null
  return taught.find((c) => c.id === courseId) ?? notFound()
}
