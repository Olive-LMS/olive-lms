'use server'

import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { assignments, gradeItems, submissions } from '@/db/schema'
import type { FormState } from '@/lib/form-state'
import { parseRichText } from '@/lib/rich-text'
import { endOf, movedTo } from '@/lib/zoned-time'
import { getInstitutionSettings } from '@/server/queries/institution'
import { day, field, refuse, saved } from '../form'
import { requireTaughtCourse } from './access'

const GONE = 'That is no longer in this course. Reload the page.'

const itemIn = (courseId: string, form: FormData) =>
  and(eq(gradeItems.id, field(form, 'itemId')), eq(gradeItems.courseId, courseId))

/** Lets students hand work in for a graded item, or changes how they do. */
export async function saveAssignment(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const accepts = {
    acceptsText: form.has('acceptsText'),
    acceptsLink: form.has('acceptsLink'),
    acceptsFiles: form.has('acceptsFiles'),
  }
  if (!Object.values(accepts).some(Boolean)) return refuse('Choose at least one way to hand in.')
  const late = z
    .enum(['refuse', 'until', 'accept'], 'Choose what happens to late work.')
    .safeParse(field(form, 'late'))
  if (!late.success) return refuse(late.error)
  const until = day('Choose the last day for late work.').safeParse(field(form, 'lateUntil'))
  if (late.data === 'until' && !until.success) return refuse(until.error)
  const typedAttempts = field(form, 'attempts')
  if (typedAttempts !== '' && !/^[1-9]\d?$/.test(typedAttempts)) {
    return refuse('Enter how many times, from 1 to 99, or leave it empty for no limit.')
  }

  const [item] = await getDb().select().from(gradeItems).where(itemIn(course.id, form))
  if (!item) return refuse(GONE)
  const here = eq(assignments.gradeItemId, item.id)
  const [current] = await getDb().select().from(assignments).where(here)
  const { timeZone } = await getInstitutionSettings(course.orgId)
  const lateUntil =
    late.data === 'until' ? movedTo(until.data!, endOf, current?.lateUntil, timeZone) : null
  if (lateUntil && lateUntil <= item.dueAt) {
    return refuse('The last day for late work has to be after the due date.')
  }
  const settings = {
    ...accepts,
    instructions: parseRichText(field(form, 'instructions')),
    latePolicy: late.data,
    lateUntil,
    maxAttempts: typedAttempts === '' ? null : Number(typedAttempts),
  }
  await getDb()
    .insert(assignments)
    .values({ gradeItemId: item.id, orgId: course.orgId, ...settings })
    .onConflictDoUpdate({ target: assignments.gradeItemId, set: settings })
  return saved('Saved. Students can see this now.')
}

/** Goes back to an item that is only marked. Refused once anyone has handed something in. */
export async function stopCollecting(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  return getDb().transaction(async (tx) => {
    const [item] = await tx.select().from(gradeItems).where(itemIn(course.id, form))
    if (!item) return refuse(GONE)
    // Held so that work cannot arrive between the count and the delete, which
    // would take it along.
    const here = eq(assignments.gradeItemId, item.id)
    await tx.select().from(assignments).where(here).for('update')
    if ((await tx.$count(submissions, eq(submissions.gradeItemId, item.id))) > 0) {
      return refuse('Students have already handed work in, so this has to stay.')
    }
    await tx.delete(assignments).where(here)
    return saved('Students no longer hand this in.')
  })
}
