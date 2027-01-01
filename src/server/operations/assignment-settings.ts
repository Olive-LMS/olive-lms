import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { assignments, gradeItems, submissions } from '@/db/schema'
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
import { richText } from './text'

export type Assignment = typeof assignments.$inferSelect

const LAST_DAY = 'teaching.assignment.lateUntil' satisfies MessageKey
const HOW_MANY = 'teaching.assignment.attempts' satisfies MessageKey

const settings = z.object({
  courseId: z.string(),
  itemId: z.string(),
  accepts: z
    .object({ text: z.boolean(), link: z.boolean(), files: z.boolean() })
    .refine(
      ({ text, link, files }) => text || link || files,
      'teaching.assignment.accepts' satisfies MessageKey,
    ),
  late: z
    .object({
      policy: z
        .string()
        .pipe(
          z.enum(['refuse', 'until', 'accept'], 'teaching.assignment.late' satisfies MessageKey),
        ),
      /** A calendar day. Left out unless the policy is `until`, which needs one. */
      until: z.string().nullable(),
    })
    .refine(
      ({ policy, until }) => policy !== 'until' || day(LAST_DAY).safeParse(until).success,
      LAST_DAY,
    ),
  /** Null when a student may hand in as often as they like. */
  maxAttempts: z.number(HOW_MANY).int(HOW_MANY).min(1, HOW_MANY).max(99, HOW_MANY).nullable(),
  instructions: richText({
    tooLong: 'teaching.assignment.instructions.tooLong',
    badLink: 'teaching.assignment.instructions.badLink',
    malformed: 'teaching.assignment.instructions.unreadable',
  }),
})

const itemIn = (courseId: string, itemId: string) =>
  and(eq(gradeItems.id, itemId), eq(gradeItems.courseId, courseId))

/** Lets students hand work in for a graded item, or changes how they do. */
export async function saveAssignment(
  actor: Actor,
  input: z.input<typeof settings>,
  now: string,
): Promise<Result<Assignment>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = settings.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { itemId, accepts, late, maxAttempts, instructions } = parsed.data

  const [item] = await getDb().select().from(gradeItems).where(itemIn(course.id, itemId))
  if (!item) return refused(NOT_IN_COURSE)
  const here = eq(assignments.gradeItemId, item.id)
  const [current] = await getDb().select().from(assignments).where(here)
  const { timeZone } = await getInstitutionSettings(actor.orgId)
  const lateUntil =
    late.policy === 'until' ? movedTo(late.until!, endOf, current?.lateUntil, timeZone) : null
  if (lateUntil && lateUntil <= item.dueAt) {
    const message = 'teaching.assignment.lateBeforeDue' satisfies MessageKey
    return refused({ code: 'conflict', message })
  }
  const values = {
    acceptsText: accepts.text,
    acceptsLink: accepts.link,
    acceptsFiles: accepts.files,
    instructions,
    latePolicy: late.policy,
    lateUntil,
    maxAttempts,
  }
  const [assignment] = await getDb()
    .insert(assignments)
    .values({ gradeItemId: item.id, orgId: course.orgId, ...values, createdAt: now })
    .onConflictDoUpdate({ target: assignments.gradeItemId, set: values })
    .returning()
  return ok(assignment!)
}

/**
 * Goes back to an item that is only marked. Refused once anyone has handed
 * something in. Answers with the settings there were, or null when there were none.
 */
export async function stopCollecting(
  actor: Actor,
  input: { courseId: string; itemId: string },
  _now: string,
): Promise<Result<Assignment | null>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  return getDb().transaction(async (tx): Promise<Result<Assignment | null>> => {
    const [item] = await tx.select().from(gradeItems).where(itemIn(course.id, input.itemId))
    if (!item) return refused(NOT_IN_COURSE)
    // Held so that work cannot arrive between the count and the delete, which
    // would take it along.
    const here = eq(assignments.gradeItemId, item.id)
    await tx.select().from(assignments).where(here).for('update')
    if ((await tx.$count(submissions, eq(submissions.gradeItemId, item.id))) > 0) {
      const message = 'teaching.assignment.handedIn' satisfies MessageKey
      return refused({ code: 'conflict', message })
    }
    const [stopped] = await tx.delete(assignments).where(here).returning()
    return ok(stopped ?? null)
  })
}
