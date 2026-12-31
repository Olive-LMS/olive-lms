'use server'

import { and, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { enrollments, users } from '@/db/schema'
import type { FormState } from '@/lib/form-state'
import { requireTaughtCourse } from './access'
import { field, refuse, saved } from '../form'

const MAX_AT_ONCE = 500

/**
 * Enrolls everyone whose address was given, one or many. Says which addresses
 * have no account instead of refusing the rest over them.
 */
export async function enrollPeople(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const role = z.enum(['student', 'instructor'], 'Choose a role.').safeParse(field(form, 'role'))
  if (!role.success) return refuse(role.error)

  const typed = field(form, 'emails').toLowerCase()
  const emails = [...new Set(typed.split(/[\s,;]+/).filter(Boolean))]
  if (emails.length === 0) return refuse('Enter at least one email address.')
  if (emails.length > MAX_AT_ONCE) return refuse(`Enroll at most ${MAX_AT_ONCE} people at a time.`)

  const db = getDb()
  const people = await db
    .select()
    .from(users)
    .where(and(eq(users.orgId, course.orgId), inArray(users.email, emails)))
  const known = new Set(people.map((p) => p.email))
  const unknown = emails.filter((email) => !known.has(email))

  if (role.data === 'instructor') {
    const learner = people.find((p) => p.role === 'learner')
    if (learner) {
      return refuse(`${learner.name} is a learner, and only educators can teach a course.`)
    }
  }

  const added =
    people.length === 0
      ? []
      : await db
          .insert(enrollments)
          .values(
            people.map((p) => ({
              orgId: course.orgId,
              userId: p.id,
              courseId: course.id,
              role: role.data,
            })),
          )
          .onConflictDoNothing()
          .returning()

  const nobody = unknown.length > 0 ? `No account for ${unknown.join(', ')}.` : ''
  if (added.length === 0) return refuse(nobody || 'Everyone you listed is already in this course.')
  const already = people.length - added.length
  return saved(
    [
      `Enrolled ${added.length} ${added.length === 1 ? 'person' : 'people'}.`,
      already > 0 && `${already} already in this course.`,
      nobody,
    ]
      .filter(Boolean)
      .join(' '),
  )
}

/** Takes someone out of a course. Their progress and marks stay, and return with them. */
export async function removePerson(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const inCourse = eq(enrollments.courseId, course.id)

  return getDb().transaction(async (tx) => {
    // Every instructor's row, held until this commits, so two instructors
    // removing each other cannot leave the course with neither.
    const instructors = await tx
      .select()
      .from(enrollments)
      .where(and(inCourse, eq(enrollments.role, 'instructor')))
      .for('update')
    const userId = field(form, 'userId')
    if (instructors.length === 1 && instructors[0]!.userId === userId) {
      return refuse('Add another instructor before removing the only one.')
    }
    await tx.delete(enrollments).where(and(inCourse, eq(enrollments.userId, userId)))
    return saved('Removed from the course.')
  })
}
