import { and, eq, gt } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { assignments, gradeCategories, gradeItems, grades, submissions } from '@/db/schema'
import { day } from '@/lib/day'
import { endOf, movedTo } from '@/lib/zoned-time'
import { getInstitutionSettings } from '@/server/queries/institution'
import { taughtCourse } from '@/server/queries/taught-courses'
import {
  invalid,
  NOT_IN_COURSE,
  ok,
  refused,
  type Actor,
  type MessageKey,
  type Result,
} from './operation'
import { requiredText } from './text'

export type GradeCategory = typeof gradeCategories.$inferSelect
export type GradeItem = typeof gradeItems.$inferSelect

const TOO_LONG = 'teaching.gradeSetup.nameTooLong' satisfies MessageKey
const WEIGHT = 'teaching.gradeSetup.category.weight' satisfies MessageKey

const newCategory = z.object({
  courseId: z.string(),
  name: requiredText('teaching.gradeSetup.category.name', TOO_LONG),
  weight: z
    .number(WEIGHT)
    .min(0, WEIGHT)
    .max(100, 'teaching.gradeSetup.category.weightTooHigh' satisfies MessageKey),
})

const categoryIn = (courseId: string, categoryId: string) =>
  and(eq(gradeCategories.id, categoryId), eq(gradeCategories.courseId, courseId))

/** Adds a weighted category to a course the actor teaches. */
export async function addCategory(
  actor: Actor,
  input: z.input<typeof newCategory>,
  now: string,
): Promise<Result<GradeCategory>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = newCategory.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const [category] = await getDb()
    .insert(gradeCategories)
    .values({ orgId: course.orgId, ...parsed.data, createdAt: now })
    .returning()
  return ok(category!)
}

const changedCategory = newCategory.extend({ categoryId: z.string() })

/** Changes the name and weight of a category. */
export async function updateCategory(
  actor: Actor,
  input: z.input<typeof changedCategory>,
  _now: string,
): Promise<Result<GradeCategory>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = changedCategory.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { categoryId, name, weight } = parsed.data
  const [category] = await getDb()
    .update(gradeCategories)
    .set({ name, weight })
    .where(categoryIn(course.id, categoryId))
    .returning()
  return category ? ok(category) : refused(NOT_IN_COURSE)
}

/** Deletes a category with no items in it, and answers with what it was. */
export async function deleteCategory(
  actor: Actor,
  input: { courseId: string; categoryId: string },
  _now: string,
): Promise<Result<GradeCategory>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const here = categoryIn(course.id, input.categoryId)
  return getDb().transaction(async (tx): Promise<Result<GradeCategory>> => {
    // Held so that an item cannot arrive between the count and the delete,
    // which would take it along.
    const [current] = await tx.select().from(gradeCategories).where(here).for('update')
    if (!current) return refused(NOT_IN_COURSE)
    if ((await tx.$count(gradeItems, eq(gradeItems.categoryId, current.id))) > 0) {
      const message = 'teaching.gradeSetup.category.inUse' satisfies MessageKey
      return refused({ code: 'conflict', message })
    }
    await tx.delete(gradeCategories).where(here)
    return ok(current)
  })
}

const POINTS = 'teaching.gradeSetup.item.points' satisfies MessageKey

const newItem = z.object({
  courseId: z.string(),
  name: requiredText('teaching.gradeSetup.item.name', TOO_LONG),
  categoryId: z.string(),
  pointsPossible: z
    .number(POINTS)
    .min(0, POINTS)
    .positive('teaching.gradeSetup.item.noPoints' satisfies MessageKey),
  /** A calendar day. Work can arrive until it ends. */
  due: day('teaching.gradeSetup.item.due' satisfies MessageKey),
})

const NO_CATEGORY = {
  code: 'not_found',
  message: 'teaching.gradeSetup.item.category' satisfies MessageKey,
} as const

/** Adds something to mark to a course the actor teaches. */
export async function addItem(
  actor: Actor,
  input: z.input<typeof newItem>,
  now: string,
): Promise<Result<GradeItem>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = newItem.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { due, ...values } = parsed.data
  const db = getDb()
  if (!(await db.$count(gradeCategories, categoryIn(course.id, values.categoryId)))) {
    return refused(NO_CATEGORY)
  }
  const { timeZone } = await getInstitutionSettings(actor.orgId)
  const [item] = await db
    .insert(gradeItems)
    .values({ orgId: course.orgId, ...values, dueAt: endOf(due, timeZone), createdAt: now })
    .returning()
  return ok(item!)
}

const changedItem = newItem.extend({ itemId: z.string() })

const itemIn = (courseId: string, itemId: string) =>
  and(eq(gradeItems.id, itemId), eq(gradeItems.courseId, courseId))

/** Changes an item. It cannot be worth less than a mark somebody has for it. */
export async function updateItem(
  actor: Actor,
  input: z.input<typeof changedItem>,
  _now: string,
): Promise<Result<GradeItem>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = changedItem.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { itemId, name, categoryId, pointsPossible, due } = parsed.data
  const { timeZone } = await getInstitutionSettings(actor.orgId)
  return getDb().transaction(async (tx): Promise<Result<GradeItem>> => {
    if (!(await tx.$count(gradeCategories, categoryIn(course.id, categoryId)))) {
      return refused(NO_CATEGORY)
    }
    const here = itemIn(course.id, itemId)
    const [current] = await tx.select().from(gradeItems).where(here).for('update')
    if (!current) return refused(NOT_IN_COURSE)
    const above = and(eq(grades.gradeItemId, current.id), gt(grades.points, pointsPossible))
    if ((await tx.$count(grades, above)) > 0) {
      const message = 'teaching.gradeSetup.item.higherMark' satisfies MessageKey
      return refused({ code: 'conflict', message })
    }
    const dueAt = movedTo(due, endOf, current.dueAt, timeZone)
    const [item] = await tx
      .update(gradeItems)
      .set({ name, categoryId, pointsPossible, dueAt })
      .where(here)
      .returning()
    return ok(item!)
  })
}

/** Deletes an item with no marks and no work handed in, and answers with what it was. */
export async function deleteItem(
  actor: Actor,
  input: { courseId: string; itemId: string },
  _now: string,
): Promise<Result<GradeItem>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const here = itemIn(course.id, input.itemId)
  return getDb().transaction(async (tx): Promise<Result<GradeItem>> => {
    const [current] = await tx.select().from(gradeItems).where(here).for('update')
    if (!current) return refused(NOT_IN_COURSE)
    if ((await tx.$count(grades, eq(grades.gradeItemId, current.id))) > 0) {
      const message = 'teaching.gradeSetup.item.marked' satisfies MessageKey
      return refused({ code: 'conflict', message })
    }
    // Held so that work cannot arrive between the count and the delete, which
    // would take it along.
    await tx.select().from(assignments).where(eq(assignments.gradeItemId, current.id)).for('update')
    if ((await tx.$count(submissions, eq(submissions.gradeItemId, current.id))) > 0) {
      const message = 'teaching.gradeSetup.item.handedIn' satisfies MessageKey
      return refused({ code: 'conflict', message })
    }
    await tx.delete(gradeItems).where(here)
    return ok(current)
  })
}
