import { eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { getDb } from '@/db/client'
import { lessons, units } from '@/db/schema'
import { requireUser, type CurrentUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { courseStanding, isEnrolled } from '@/server/queries/enrollment'

/**
 * The gate every action on a lesson opens with: the lesson has to be one the
 * person could open right now, which `getLesson` decides the same way.
 * Otherwise it answers as one that does not exist.
 */
export async function requireOpenLesson(
  lessonId: FormDataEntryValue | null,
): Promise<{ user: CurrentUser; lesson: typeof lessons.$inferSelect }> {
  const user = await requireUser()
  const [found] = await getDb()
    .select({ lesson: lessons, courseId: units.courseId })
    .from(lessons)
    .innerJoin(units, eq(units.id, lessons.unitId))
    .where(eq(lessons.id, String(lessonId)))
  if (!found || !(await isEnrolled(user.id, found.courseId))) notFound()
  const { states } = await courseStanding(found.courseId, user.id, requestNow())
  return states[found.lesson.unitId] === 'locked' ? notFound() : { user, lesson: found.lesson }
}
