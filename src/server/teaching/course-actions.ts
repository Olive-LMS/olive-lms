'use server'

import { and, eq } from 'drizzle-orm'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { isDuplicate } from '@/db/errors'
import { courses, enrollments, terms } from '@/db/schema'
import type { FormState } from '@/lib/form-state'
import { teachingHref } from '@/lib/routes'
import { requireRole } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { requireTaughtCourse } from './access'
import { field, refuse, requiredText, saved } from '../form'

const details = z.object({
  code: z.string().min(1, 'Enter a course code.').max(20, 'Use a code of at most 20 characters.'),
  name: requiredText('Enter a course name.'),
  tagline: z.string().max(200),
  termId: z.string(),
})

const read = (form: FormData) =>
  details.safeParse({
    code: field(form, 'code'),
    name: field(form, 'name'),
    tagline: field(form, 'tagline'),
    termId: field(form, 'termId'),
  })

const sameCode = (code: string) => refuse(`There is already a course called ${code} in that term.`)

async function termExists(orgId: string, termId: string): Promise<boolean> {
  const found = await getDb().$count(terms, and(eq(terms.id, termId), eq(terms.orgId, orgId)))
  return found > 0
}

/** Creates a draft. An educator becomes its instructor; an administrator already runs every course. */
export async function createCourse(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireRole('educator', 'admin')
  const parsed = read(form)
  if (!parsed.success) return refuse(parsed.error)
  if (!(await termExists(user.orgId, parsed.data.termId))) return refuse('Choose a term.')

  let courseId: string
  try {
    courseId = await getDb().transaction(async (tx) => {
      const [course] = await tx
        .insert(courses)
        .values({ orgId: user.orgId, ...parsed.data })
        .returning()
      if (user.role !== 'admin') {
        await tx.insert(enrollments).values({
          orgId: user.orgId,
          userId: user.id,
          courseId: course!.id,
          role: 'instructor',
        })
      }
      return course!.id
    })
  } catch (error) {
    if (isDuplicate(error)) return sameCode(parsed.data.code)
    throw error
  }
  saved('Course created.')
  redirect(teachingHref('content', courseId))
}

export async function updateCourse(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const parsed = read(form)
  if (!parsed.success) return refuse(parsed.error)
  if (!(await termExists(course.orgId, parsed.data.termId))) return refuse('Choose a term.')

  try {
    await getDb().update(courses).set(parsed.data).where(eq(courses.id, course.id))
  } catch (error) {
    if (isDuplicate(error)) return sameCode(parsed.data.code)
    throw error
  }
  return saved('Course details saved.')
}

export async function publishCourse(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  await getDb().update(courses).set({ publishedAt: requestNow() }).where(eq(courses.id, course.id))
  return saved(`${course.code} is open to its students.`)
}

/** Hides a course from its students. Their progress and marks stay for when it opens again. */
export async function unpublishCourse(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  await getDb().update(courses).set({ publishedAt: null }).where(eq(courses.id, course.id))
  return saved(`${course.code} is a draft again.`)
}
