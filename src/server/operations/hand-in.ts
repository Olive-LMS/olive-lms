import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { enrollments, submissionFiles, submissions } from '@/db/schema'
import type { RichText } from '@/fixtures/types'
import { MAX_FILES } from '@/lib/files'
import { parseRichText } from '@/lib/rich-text'
import { webAddress } from '@/lib/video-link'
import { handInWindow } from '@/server/derive/hand-in'
import { claimFiles } from '@/server/files/files'
import { openAssignment } from '@/server/queries/assignment'
import { invalid, ok, refused, type Actor, type Result } from './operation'

export type Submission = typeof submissions.$inferSelect

const CLOSED = {
  time: 'This is closed, so nothing more can be handed in.',
  attempts: 'You have used every attempt.',
} as const

const WHICH_ATTEMPT = 'Say which attempt this is, counting from 1.'

const work = z
  .object({
    itemId: z.string(),
    /** Formatted text, or null when there is none. */
    body: z
      .custom<RichText>()
      .nullable()
      .transform((typed, context) => {
        if (typed === null) return null
        const doc = parseRichText(JSON.stringify(typed) ?? '')
        if (!doc) context.addIssue('Write your answer again. It was empty or could not be read.')
        return doc
      }),
    /** A web address, or null when there is none. */
    link: z
      .string()
      .nullable()
      .transform((typed, context) => {
        if (typed === null) return null
        const address = webAddress(typed)
        if (!address) context.addIssue('Paste the whole link, starting with https://.')
        return address?.href ?? null
      }),
    /** Uploads of the actor's own to this course. Naming one twice hands it in once. */
    fileIds: z
      .array(z.string())
      .transform((ids) => [...new Set(ids)])
      .pipe(z.array(z.string()).max(MAX_FILES, `Hand in at most ${MAX_FILES} files at a time.`)),
    /** Which attempt the actor means this to be, so that sending it twice counts once. */
    attempt: z.number(WHICH_ATTEMPT).int(WHICH_ATTEMPT).min(1, WHICH_ATTEMPT),
  })
  .refine(({ body, link, fileIds }) => body || link || fileIds.length > 0, 'Add your work first.')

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
      return refused({ code: 'conflict', message: 'Only students hand work in.' })
    }

    const mine = and(eq(submissions.gradeItemId, gradeItemId), eq(submissions.userId, actor.id))
    const made = await tx.$count(submissions, mine)
    if (attempt !== made + 1) {
      const message = 'You have already handed this in. Reload the page to see it.'
      return refused({ code: 'conflict', message })
    }
    const { closed } = handInWindow({ ...assignment, dueAt: item.dueAt }, made, now)
    if (closed) return refused({ code: 'conflict', message: CLOSED[closed] })
    if (!(await claimFiles(tx, actor, item.courseId, fileIds))) {
      const message = 'One of those uploads is no longer here. Remove it and choose the file again.'
      return refused({ code: 'not_found', message })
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
