import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { enrollments, submissionFiles, submissions } from '@/db/schema'
import type { RichText } from '@/fixtures/types'
import { MAX_FILES } from '@/lib/files'
import { readRichText, type RichTextProblem } from '@/lib/rich-text'
import { webAddress } from '@/lib/video-link'
import { handInWindow } from '@/server/derive/hand-in'
import { claimFiles } from '@/server/files/files'
import { openAssignment } from '@/server/queries/assignment'
import { invalid, ok, refused, type Actor, type MessageKey, type Result } from './operation'

export type Submission = typeof submissions.$inferSelect

const CLOSED = {
  time: 'assignment.closed.time',
  attempts: 'assignment.closed.attempts',
} as const

const UNREADABLE = {
  tooLong: 'assignment.handIn.answerTooLong',
  badLink: 'assignment.handIn.answerBadLink',
  malformed: 'assignment.handIn.answerUnreadable',
} as const satisfies Record<RichTextProblem, MessageKey>

const WHICH_ATTEMPT = 'assignment.handIn.whichAttempt' satisfies MessageKey

const work = z
  .object({
    itemId: z.string(),
    /** Formatted text, as a document or as the JSON an editor sends for one, or null. */
    body: z
      .custom<RichText | string>()
      .nullable()
      .transform((typed, context) => {
        if (typed === null) return null
        const read = readRichText(typed)
        if (read.ok) return read.doc
        context.addIssue(UNREADABLE[read.problem])
        return null
      }),
    /** A web address, or null when there is none. */
    link: z
      .string()
      .nullable()
      .transform((typed, context) => {
        if (typed === null) return null
        const address = webAddress(typed)
        if (!address) context.addIssue('assignment.handIn.badLink' satisfies MessageKey)
        return address?.href ?? null
      }),
    /** Uploads of the actor's own to this course. Naming one twice hands it in once. */
    fileIds: z
      .array(z.string())
      .transform((ids) => [...new Set(ids)])
      .pipe(
        z.array(z.string()).max(MAX_FILES, 'assignment.handIn.tooManyFiles' satisfies MessageKey),
      ),
    /** Which attempt the actor means this to be, so that sending it twice counts once. */
    attempt: z.number(WHICH_ATTEMPT).int(WHICH_ATTEMPT).min(1, WHICH_ATTEMPT),
  })
  .refine(
    ({ body, link, fileIds }) => body || link || fileIds.length > 0,
    'assignment.handIn.nothing' satisfies MessageKey,
  )

/**
 * Hands everything given in as one new attempt of the actor's, or nothing. A
 * kind of work the assignment does not take is left out.
 */
export async function handIn(
  actor: Actor,
  input: z.input<typeof work>,
  now: string,
): Promise<Result<Submission>> {
  const assignment = await openAssignment(actor, input.itemId)
  if (!assignment) return refused({ code: 'not_found' })
  const { item, gradeItemId } = assignment
  const parsed = work.safeParse({
    ...input,
    body: assignment.acceptsText ? input.body : null,
    link: assignment.acceptsLink ? input.link : null,
    fileIds: assignment.acceptsFiles ? input.fileIds : [],
  })
  if (!parsed.success) return invalid(parsed.error)
  const { body, link, fileIds, attempt } = parsed.data

  return getDb().transaction(async (tx): Promise<Result<Submission>> => {
    // Held so that two hand-ins at once are counted one after the other.
    const [enrollment] = await tx
      .select()
      .from(enrollments)
      .where(and(eq(enrollments.userId, actor.id), eq(enrollments.courseId, item.courseId)))
      .for('update')
    if (enrollment?.role !== 'student') {
      return refused({
        code: 'conflict',
        message: 'assignment.handIn.studentsOnly' satisfies MessageKey,
      })
    }

    const mine = and(eq(submissions.gradeItemId, gradeItemId), eq(submissions.userId, actor.id))
    const made = await tx.$count(submissions, mine)
    if (attempt !== made + 1) {
      return refused({
        code: 'conflict',
        message: 'assignment.handIn.already' satisfies MessageKey,
      })
    }
    const { closed } = handInWindow({ ...assignment, dueAt: item.dueAt }, made, now)
    if (closed) return refused({ code: 'conflict', message: CLOSED[closed] })
    if (!(await claimFiles(tx, actor, item.courseId, fileIds))) {
      return refused({
        code: 'not_found',
        message: 'assignment.handIn.uploadGone' satisfies MessageKey,
      })
    }

    const [submission] = await tx
      .insert(submissions)
      .values({
        orgId: assignment.orgId,
        gradeItemId,
        userId: actor.id,
        attempt,
        body,
        link,
        submittedAt: now,
      })
      .returning()
    if (fileIds.length > 0) {
      await tx.insert(submissionFiles).values(
        fileIds.map((fileId) => ({
          fileId,
          orgId: assignment.orgId,
          submissionId: submission!.id,
        })),
      )
    }
    return ok(submission!)
  })
}
