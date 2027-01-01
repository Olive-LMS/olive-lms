'use server'

import type { FormState } from '@/lib/form-state'
import { parseRichText } from '@/lib/rich-text'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import * as materialOperations from '@/server/operations/material'
import { answer, field } from '../form'

/**
 * Every field a block can have. The operation keeps those its kind has, and
 * refuses a kind there is not.
 */
const blockOf = (form: FormData) =>
  ({
    kind: field(form, 'kind'),
    doc: parseRichText(field(form, 'doc')),
    url: field(form, 'url'),
    title: field(form, 'title'),
    alt: field(form, 'alt'),
    fileId: field(form, 'fileId'),
  }) as materialOperations.BlockInput

export async function addBlock(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = {
    courseId: field(form, 'courseId'),
    lessonId: field(form, 'lessonId'),
    block: blockOf(form),
  }
  return answer(
    await materialOperations.addBlock(user, input, requestNow()),
    () => 'Added to the lesson.',
  )
}

export async function updateBlock(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = {
    courseId: field(form, 'courseId'),
    lessonId: field(form, 'lessonId'),
    blockId: field(form, 'blockId'),
    version: Number(field(form, 'version')),
    block: blockOf(form),
  }
  return answer(await materialOperations.updateBlock(user, input, requestNow()), () => 'Saved.')
}

export async function moveBlock(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = {
    courseId: field(form, 'courseId'),
    lessonId: field(form, 'lessonId'),
    blockId: field(form, 'blockId'),
    direction: field(form, 'direction') === 'up' ? 'up' : 'down',
  } as const
  return answer(await materialOperations.moveBlock(user, input, requestNow()), () => 'Moved.')
}

export async function deleteBlock(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = {
    courseId: field(form, 'courseId'),
    lessonId: field(form, 'lessonId'),
    blockId: field(form, 'blockId'),
  }
  return answer(await materialOperations.deleteBlock(user, input, requestNow()), () => 'Deleted.')
}

export async function saveTranscript(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = {
    courseId: field(form, 'courseId'),
    lessonId: field(form, 'lessonId'),
    transcript: field(form, 'transcript'),
  }
  return answer(await materialOperations.saveTranscript(user, input, requestNow()), (cues) =>
    cues.length > 0 ? 'Transcript saved.' : 'Transcript removed.',
  )
}
