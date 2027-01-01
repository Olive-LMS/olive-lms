'use server'

import { getTranslations } from 'next-intl/server'
import type { FormState } from '@/lib/form-state'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { answer, field } from '@/server/form'
import * as progressOperations from '@/server/operations/lesson-progress'
import * as noteOperations from '@/server/operations/notes'

export async function completeLesson(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const t = await getTranslations('lesson')
  const input = { lessonId: field(form, 'lessonId') }
  return answer(await progressOperations.completeLesson(user, input, requestNow()), () =>
    t('actions.markedComplete'),
  )
}

export async function reopenLesson(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const t = await getTranslations('lesson')
  const input = { lessonId: field(form, 'lessonId') }
  return answer(await progressOperations.reopenLesson(user, input, requestNow()), () =>
    t('actions.markedNotComplete'),
  )
}

/**
 * Remembers how far into the video someone is. Sent in the background while it
 * plays, so a place that was saved announces nothing and refreshes nothing.
 */
export async function savePosition(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = { lessonId: field(form, 'lessonId'), seconds: Number(field(form, 'seconds')) }
  const result = await progressOperations.savePosition(user, input, requestNow())
  return result.ok ? {} : answer(result, () => '')
}

export async function addNote(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const t = await getTranslations('lesson')
  // Empty on a lesson with no video, where a note is about the whole of it.
  const at = field(form, 'atSeconds')
  const input = {
    lessonId: field(form, 'lessonId'),
    body: field(form, 'body'),
    atSeconds: at === '' ? null : Number(at),
  }
  return answer(await noteOperations.addNote(user, input, requestNow()), () => t('notes.added'))
}

export async function updateNote(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const t = await getTranslations('lesson')
  const input = {
    lessonId: field(form, 'lessonId'),
    noteId: field(form, 'noteId'),
    body: field(form, 'body'),
  }
  return answer(await noteOperations.updateNote(user, input, requestNow()), () => t('notes.saved'))
}

export async function deleteNote(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const t = await getTranslations('lesson')
  const input = { lessonId: field(form, 'lessonId'), noteId: field(form, 'noteId') }
  return answer(await noteOperations.deleteNote(user, input, requestNow()), () =>
    t('notes.deleted'),
  )
}
