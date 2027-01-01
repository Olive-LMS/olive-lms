'use server'

import { and, eq, gt } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import {
  assignments,
  enrollments,
  gradeCategories,
  gradeItems,
  grades,
  submissions,
  users,
} from '@/db/schema'
import type { FormState } from '@/lib/form-state'
import { endOf, movedTo } from '@/lib/zoned-time'
import { requestNow } from '@/server/clock'
import { getInstitutionSettings } from '@/server/queries/institution'
import { requireTaughtCourse } from './access'
import { day, field, refuse, requiredText, saved } from '../form'

const GONE = 'That is no longer in this course. Reload the page.'

/** Typed numbers only: `Number('')` is 0, and an empty box is not a zero. */
const number = (message: string) =>
  z
    .string()
    .regex(/^\d+(\.\d+)?$/, message)
    .transform(Number)

const category = z.object({
  name: requiredText('Enter a category name.'),
  weight: number('Enter the weight as a percentage, like 40.').refine(
    (weight) => weight <= 100,
    'A weight is at most 100%.',
  ),
})

const readCategory = (form: FormData) =>
  category.safeParse({ name: field(form, 'name'), weight: field(form, 'weight') })

export async function addCategory(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const parsed = readCategory(form)
  if (!parsed.success) return refuse(parsed.error)
  await getDb()
    .insert(gradeCategories)
    .values({ orgId: course.orgId, courseId: course.id, ...parsed.data })
  return saved(`Added “${parsed.data.name}”.`)
}

export async function updateCategory(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const parsed = readCategory(form)
  if (!parsed.success) return refuse(parsed.error)
  const changed = await getDb()
    .update(gradeCategories)
    .set(parsed.data)
    .where(
      and(
        eq(gradeCategories.id, field(form, 'categoryId')),
        eq(gradeCategories.courseId, course.id),
      ),
    )
    .returning()
  return changed.length > 0 ? saved('Category saved.') : refuse(GONE)
}

export async function deleteCategory(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const id = field(form, 'categoryId')
  const here = and(eq(gradeCategories.id, id), eq(gradeCategories.courseId, course.id))
  return getDb().transaction(async (tx) => {
    // Held so that an item cannot arrive between the count and the delete,
    // which would take it along.
    const [current] = await tx.select().from(gradeCategories).where(here).for('update')
    if (!current) return refuse(GONE)
    if ((await tx.$count(gradeItems, eq(gradeItems.categoryId, id))) > 0) {
      return refuse('Move or delete the items in this category first.')
    }
    await tx.delete(gradeCategories).where(here)
    return saved('Category deleted.')
  })
}

const item = z.object({
  name: requiredText('Enter a name.'),
  categoryId: z.string(),
  pointsPossible: number('Enter the points it is worth, like 20.').refine(
    (points) => points > 0,
    'It has to be worth more than 0 points.',
  ),
  due: day('Choose a due date.'),
})

const readItem = (form: FormData) =>
  item.safeParse({
    name: field(form, 'name'),
    categoryId: field(form, 'categoryId'),
    pointsPossible: field(form, 'points'),
    due: field(form, 'due'),
  })

async function categoryIsIn(courseId: string, categoryId: string): Promise<boolean> {
  const here = and(eq(gradeCategories.id, categoryId), eq(gradeCategories.courseId, courseId))
  return (await getDb().$count(gradeCategories, here)) > 0
}

export async function addItem(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const parsed = readItem(form)
  if (!parsed.success) return refuse(parsed.error)
  const { due, ...values } = parsed.data
  if (!(await categoryIsIn(course.id, values.categoryId))) return refuse('Choose a category.')
  const { timeZone } = await getInstitutionSettings(course.orgId)
  await getDb()
    .insert(gradeItems)
    .values({ orgId: course.orgId, courseId: course.id, ...values, dueAt: endOf(due, timeZone) })
  return saved(`Added “${values.name}”.`)
}

export async function updateItem(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const parsed = readItem(form)
  if (!parsed.success) return refuse(parsed.error)
  const { due, ...values } = parsed.data
  if (!(await categoryIsIn(course.id, values.categoryId))) return refuse('Choose a category.')
  const { timeZone } = await getInstitutionSettings(course.orgId)

  return getDb().transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(gradeItems)
      .where(and(eq(gradeItems.id, field(form, 'itemId')), eq(gradeItems.courseId, course.id)))
      .for('update')
    if (!current) return refuse(GONE)
    const above = and(eq(grades.gradeItemId, current.id), gt(grades.points, values.pointsPossible))
    if ((await tx.$count(grades, above)) > 0) {
      return refuse('Someone already has a higher mark than that. Change the mark first.')
    }
    const dueAt = movedTo(due, endOf, current.dueAt, timeZone)
    await tx
      .update(gradeItems)
      .set({ ...values, dueAt })
      .where(eq(gradeItems.id, current.id))
    return saved('Item saved.')
  })
}

export async function deleteItem(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  return getDb().transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(gradeItems)
      .where(and(eq(gradeItems.id, field(form, 'itemId')), eq(gradeItems.courseId, course.id)))
      .for('update')
    if (!current) return refuse(GONE)
    if ((await tx.$count(grades, eq(grades.gradeItemId, current.id))) > 0) {
      return refuse('This has marks. Clear them before deleting it.')
    }
    // Held so that work cannot arrive between the count and the delete, which
    // would take it along.
    await tx.select().from(assignments).where(eq(assignments.gradeItemId, current.id)).for('update')
    if ((await tx.$count(submissions, eq(submissions.gradeItemId, current.id))) > 0) {
      return refuse('Students have handed work in for this, so it has to stay.')
    }
    await tx.delete(gradeItems).where(eq(gradeItems.id, current.id))
    return saved('Item deleted.')
  })
}

/**
 * Saves a whole class's marks for one item, or none of them.
 *
 * The form sends each mark beside the one it was showing. Only rows that
 * differ are written, and one that somebody else has changed in the meantime
 * stops the save: the second person to press the button would otherwise undo
 * the first one's marking without either of them seeing it.
 */
export async function saveMarks(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))

  return getDb().transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(gradeItems)
      .where(and(eq(gradeItems.id, field(form, 'itemId')), eq(gradeItems.courseId, course.id)))
      .for('update')
    if (!current) return refuse(GONE)

    const students = await tx
      .select({ id: users.id, name: users.name })
      .from(enrollments)
      .innerJoin(users, eq(users.id, enrollments.userId))
      .where(and(eq(enrollments.courseId, course.id), eq(enrollments.role, 'student')))
    const existing = new Map(
      (await tx.select().from(grades).where(eq(grades.gradeItemId, current.id))).map((g) => [
        g.userId,
        g,
      ]),
    )

    let changes = 0
    const writes: (() => Promise<unknown>)[] = []
    for (const student of students) {
      // Enrolled after the form was opened, so the form says nothing about them.
      if (!form.has(`mark:${student.id}`)) continue
      const typed = field(form, `mark:${student.id}`)
      const feedback = field(form, `feedback:${student.id}`)
      const before = existing.get(student.id)
      const shown = field(form, `was:${student.id}`)
      const shownFeedback = field(form, `wasFeedback:${student.id}`)
      if (typed === shown && feedback === shownFeedback) continue

      if (shown !== String(before?.points ?? '') || shownFeedback !== (before?.feedback ?? '')) {
        return refuse(`Someone else has changed ${student.name}’s mark. Reload to see it.`)
      }
      changes++
      const mine = and(eq(grades.gradeItemId, current.id), eq(grades.userId, student.id))
      if (typed === '') {
        if (feedback !== '') return refuse(`Give ${student.name} a mark to go with the feedback.`)
        writes.push(() => tx.delete(grades).where(mine))
        continue
      }
      const points = number('').safeParse(typed)
      if (!points.success || points.data > current.pointsPossible) {
        return refuse(`${student.name}’s mark has to be from 0 to ${current.pointsPossible}.`)
      }
      if (feedback.length > 2000) return refuse(`Shorten the feedback for ${student.name}.`)
      const values = { points: points.data, feedback, gradedAt: requestNow() }
      writes.push(() =>
        before
          ? tx.update(grades).set(values).where(mine)
          : tx.insert(grades).values({
              orgId: course.orgId,
              userId: student.id,
              gradeItemId: current.id,
              ...values,
            }),
      )
    }

    if (changes === 0) return refuse('Nothing has changed.')
    for (const write of writes) await write()
    return saved(`Saved ${changes} ${changes === 1 ? 'mark' : 'marks'}.`)
  })
}
