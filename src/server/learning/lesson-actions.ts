'use server'

import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { lessonProgress, notes } from '@/db/schema'
import type { FormState } from '@/lib/form-state'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { answer, field, refuse, saved } from '@/server/form'
import * as noteOperations from '@/server/operations/notes'
import { requireOpenLesson } from './access'

export async function completeLesson(_previous: FormState, form: FormData): Promise<FormState> {
  const { user, lesson } = await requireOpenLesson(form.get('lessonId'))
  const now = requestNow()
  await getDb()
    .insert(lessonProgress)
    .values({
      orgId: user.orgId,
      userId: user.id,
      lessonId: lesson.id,
      completedAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [lessonProgress.userId, lessonProgress.lessonId],
      set: { completedAt: now, updatedAt: now },
    })
  return saved('Lesson marked complete')
}

/** Undoes `completeLesson`. A unit that opened because of it closes again. */
export async function reopenLesson(_previous: FormState, form: FormData): Promise<FormState> {
  const { user, lesson } = await requireOpenLesson(form.get('lessonId'))
  await getDb()
    .update(lessonProgress)
    .set({ completedAt: null, updatedAt: requestNow() })
    .where(and(eq(lessonProgress.userId, user.id), eq(lessonProgress.lessonId, lesson.id)))
  return saved('Lesson marked not complete')
}

const position = z.coerce.number().pipe(noteOperations.videoPosition)

/**
 * Remembers how far into the video someone is. Sent in the background while it
 * plays, so it answers with nothing to announce and refreshes nothing.
 */
export async function savePosition(_previous: FormState, form: FormData): Promise<FormState> {
  const { user, lesson } = await requireOpenLesson(form.get('lessonId'))
  const at = position.safeParse(field(form, 'seconds'))
  if (!at.success) return refuse(at.error)
  const place = { positionSeconds: at.data, updatedAt: requestNow() }
  await getDb()
    .insert(lessonProgress)
    .values({ orgId: user.orgId, userId: user.id, lessonId: lesson.id, ...place })
    .onConflictDoUpdate({ target: [lessonProgress.userId, lessonProgress.lessonId], set: place })
  return {}
}

export async function addNote(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  // Empty on a lesson with no video, where a note is about the whole of it.
  const at = field(form, 'atSeconds')
  const input = {
    lessonId: field(form, 'lessonId'),
    body: field(form, 'body'),
    atSeconds: at === '' ? null : Number(at),
  }
  return answer(await noteOperations.addNote(user, input, requestNow()), () => 'Note added.')
}

const GONE = 'That note is no longer here. Reload the page.'

const myNote = (userId: string, lessonId: string, noteId: string) =>
  and(eq(notes.id, noteId), eq(notes.userId, userId), eq(notes.lessonId, lessonId))

export async function updateNote(_previous: FormState, form: FormData): Promise<FormState> {
  const { user, lesson } = await requireOpenLesson(form.get('lessonId'))
  const body = noteOperations.noteBody.safeParse(field(form, 'body'))
  if (!body.success) return refuse(body.error)
  const changed = await getDb()
    .update(notes)
    .set({ body: body.data })
    .where(myNote(user.id, lesson.id, field(form, 'noteId')))
    .returning()
  return changed.length > 0 ? saved('Note saved.') : refuse(GONE)
}

export async function deleteNote(_previous: FormState, form: FormData): Promise<FormState> {
  const { user, lesson } = await requireOpenLesson(form.get('lessonId'))
  const gone = await getDb()
    .delete(notes)
    .where(myNote(user.id, lesson.id, field(form, 'noteId')))
    .returning()
  return gone.length > 0 ? saved('Note deleted.') : refuse(GONE)
}
