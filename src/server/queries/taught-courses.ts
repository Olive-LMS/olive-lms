import { and, asc, eq } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { courses, enrollments } from '@/db/schema'
import type { CurrentUser } from '@/server/auth/current-user'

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
 * The course, if this person may change it. A learner may change none, which
 * the teaching screens decide the same way, even one they are an instructor of.
 */
export async function taughtCourse(
  user: Pick<CurrentUser, 'id' | 'orgId' | 'role'>,
  courseId: string,
): Promise<TaughtCourse | null> {
  if (user.role === 'learner') return null
  return (await taughtCourses(user)).find((c) => c.id === courseId) ?? null
}
