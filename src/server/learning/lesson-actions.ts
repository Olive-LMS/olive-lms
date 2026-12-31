'use server'

import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { lessonProgress, notes } from '@/db/schema'
import type { FormState } from '@/lib/form-state'
import { requestNow } from '@/server/clock'
import { field, refuse, saved } from '@/server/form'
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

const position = z.coerce
  .number()
  .int()
  .min(0)
  .max(24 * 60 * 60)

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

const noteBody = z
  .string()
  .min(1, 'Write something first.')
  .max(5000, 'Keep a note under 5,000 characters.')

export async function addNote(_previous: FormState, form: FormData): Promise<FormState> {
  const { user, lesson } = await requireOpenLesson(form.get('lessonId'))
  const body = noteBody.safeParse(field(form, 'body'))
  if (!body.success) return refuse(body.error)
  // Absent on a lesson with no video, where a note is about the whole of it.
  const at = field(form, 'atSeconds') === '' ? null : position.parse(field(form, 'atSeconds'))
  await getDb().insert(notes).values({
    orgId: user.orgId,
    userId: user.id,
    lessonId: lesson.id,
    atSeconds: at,
    body: body.data,
    createdAt: requestNow(),
  })
  return saved('Note added.')
}

const GONE = 'That note is no longer here. Reload the page.'

const myNote = (userId: string, lessonId: string, noteId: string) =>
  and(eq(notes.id, noteId), eq(notes.userId, userId), eq(notes.lessonId, lessonId))

export async function updateNote(_previous: FormState, form: FormData): Promise<FormState> {
  const { user, lesson } = await requireOpenLesson(form.get('lessonId'))
  const body = noteBody.safeParse(field(form, 'body'))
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
