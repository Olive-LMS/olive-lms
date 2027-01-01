import { notFound } from 'next/navigation'
import { requireRole, type CurrentUser } from '@/server/auth/current-user'
import { taughtCourse, type TaughtCourse } from '@/server/queries/taught-courses'

/**
 * The gate an action on a course opens with when it holds its own rules. A
 * course someone does not teach answers as one that does not exist.
 */
export async function requireTaughtCourse(
  courseId: FormDataEntryValue | null,
): Promise<{ user: CurrentUser; course: TaughtCourse }> {
  const user = await requireRole('educator', 'admin')
  const course = await taughtCourse(user, String(courseId))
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
