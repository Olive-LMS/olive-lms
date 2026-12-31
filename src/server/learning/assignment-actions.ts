'use server'

import { and, eq } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { enrollments, submissionFiles, submissions } from '@/db/schema'
import { MAX_FILES } from '@/lib/files'
import type { FormState } from '@/lib/form-state'
import { formatDeadline } from '@/lib/format'
import { parseRichText } from '@/lib/rich-text'
import { webAddress } from '@/lib/video-link'
import { requestNow } from '@/server/clock'
import { handInWindow } from '@/server/derive/hand-in'
import { claimFiles } from '@/server/files/files'
import { field, refuse, saved } from '../form'
import { requireOpenAssignment } from './access'

const CLOSED = {
  time: 'This is closed, so nothing more can be handed in.',
  attempts: 'You have used every attempt.',
} as const

/** Hands in everything on the form as one new attempt, or nothing. */
export async function handIn(_previous: FormState, form: FormData): Promise<FormState> {
  const { user, assignment } = await requireOpenAssignment(form.get('itemId'))
  const { item, gradeItemId } = assignment
  const now = requestNow()

  const body = assignment.acceptsText ? parseRichText(field(form, 'body')) : null
  const typedLink = assignment.acceptsLink ? field(form, 'link') : ''
  const link = webAddress(typedLink)?.href ?? null
  if (typedLink && !link) return refuse('Paste the whole link, starting with https://.')
  const fileIds = assignment.acceptsFiles ? [...new Set(form.getAll('fileId').map(String))] : []
  if (fileIds.length > MAX_FILES) return refuse(`Hand in at most ${MAX_FILES} files at a time.`)
  if (!body && !link && fileIds.length === 0) return refuse('Add your work first.')

  return getDb().transaction(async (tx) => {
    // Held so that two hand-ins at once are counted one after the other.
    const [enrollment] = await tx
      .select()
      .from(enrollments)
      .where(and(eq(enrollments.userId, user.id), eq(enrollments.courseId, item.courseId)))
      .for('update')
    if (enrollment?.role !== 'student') return refuse('Only students hand work in.')

    const mine = and(eq(submissions.gradeItemId, gradeItemId), eq(submissions.userId, user.id))
    const made = await tx.$count(submissions, mine)
    // The form says which attempt it is, so pressing the button twice, or in
    // two tabs, does not use up a second one.
    if (field(form, 'attempt') !== String(made + 1)) {
      return refuse('You have already handed this in. Reload the page to see it.')
    }
    const { closed } = handInWindow({ ...assignment, dueAt: item.dueAt }, made, now)
    if (closed) return refuse(CLOSED[closed])
    if (!(await claimFiles(tx, user, item.courseId, fileIds))) {
      return refuse('One of those uploads is no longer here. Remove it and choose the file again.')
    }

    const [submission] = await tx
      .insert(submissions)
      .values({
        orgId: assignment.orgId,
        gradeItemId,
        userId: user.id,
        attempt: made + 1,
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
    return saved(`Handed in ${formatDeadline(now)}.`)
  })
}
