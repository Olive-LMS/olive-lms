import { and, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { enrollments, users } from '@/db/schema'
import { taughtCourse } from '@/server/queries/taught-courses'
import { invalid, ok, refused, type Actor, type MessageKey, type Result } from './operation'

export type Enrollment = typeof enrollments.$inferSelect

const MAX_AT_ONCE = 500

const people = z.object({
  courseId: z.string(),
  role: z
    .string()
    .pipe(z.enum(['student', 'instructor'], 'teaching.roster.role' satisfies MessageKey)),
  /** Addresses in any case. Blank ones are left out, and one given twice counts once. */
  emails: z
    .array(z.string().trim().toLowerCase())
    .transform((emails) => [...new Set(emails.filter(Boolean))])
    .pipe(
      z
        .array(z.string())
        .min(1, 'teaching.roster.nobody' satisfies MessageKey)
        .max(MAX_AT_ONCE, 'teaching.roster.tooMany' satisfies MessageKey),
    ),
})

/** What came of each address. At least one of them is in `enrolled`. */
export type Enrolled = {
  enrolled: Enrollment[]
  /** Addresses of people who were in the course before, whose role stays what it was. */
  already: string[]
  /** Addresses nobody in the institution has. */
  unknown: string[]
}

/**
 * Enrolls everyone whose address was given in a course the actor teaches, one
 * or many. Says which addresses have no account instead of refusing the rest
 * over them, and refuses when nobody would be added.
 */
export async function enrollPeople(
  actor: Actor,
  input: z.input<typeof people>,
  now: string,
): Promise<Result<Enrolled>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = people.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { role, emails } = parsed.data

  const db = getDb()
  const found = await db
    .select()
    .from(users)
    .where(and(eq(users.orgId, course.orgId), inArray(users.email, emails)))
  const known = new Set(found.map((person) => person.email))
  const unknown = emails.filter((email) => !known.has(email))

  const learner = role === 'instructor' && found.find((person) => person.role === 'learner')
  if (learner) {
    const message = 'teaching.roster.learner' satisfies MessageKey
    return refused({ code: 'conflict', message, values: { name: learner.name } })
  }

  const enrolled =
    found.length === 0
      ? []
      : await db
          .insert(enrollments)
          .values(
            found.map((person) => ({
              orgId: course.orgId,
              userId: person.id,
              courseId: course.id,
              role,
              enrolledAt: now,
            })),
          )
          .onConflictDoNothing()
          .returning()
  if (enrolled.length === 0) {
    return unknown.length > 0
      ? refused({
          code: 'not_found',
          message: 'teaching.roster.unknown' satisfies MessageKey,
          values: { emails: unknown.join(', ') },
        })
      : refused({ code: 'conflict', message: 'teaching.roster.already' satisfies MessageKey })
  }
  const added = new Set(enrolled.map((enrollment) => enrollment.userId))
  const already = found.filter((person) => !added.has(person.id)).map((person) => person.email)
  return ok({ enrolled, already, unknown })
}

/**
 * Takes someone out of a course the actor teaches, and answers with the
 * enrollment they had, or null when they had none. Their progress and marks
 * stay, and return with them.
 */
export async function removePerson(
  actor: Actor,
  input: { courseId: string; userId: string },
  _now: string,
): Promise<Result<Enrollment | null>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const inCourse = eq(enrollments.courseId, course.id)

  return getDb().transaction(async (tx): Promise<Result<Enrollment | null>> => {
    // Every instructor's row, held until this commits, so two instructors
    // removing each other cannot leave the course with neither.
    const instructors = await tx
      .select()
      .from(enrollments)
      .where(and(inCourse, eq(enrollments.role, 'instructor')))
      .for('update')
    if (instructors.length === 1 && instructors[0]!.userId === input.userId) {
      const message = 'teaching.roster.lastInstructor' satisfies MessageKey
      return refused({ code: 'conflict', message })
    }
    const [removed] = await tx
      .delete(enrollments)
      .where(and(inCourse, eq(enrollments.userId, input.userId)))
      .returning()
    return ok(removed ?? null)
  })
}
