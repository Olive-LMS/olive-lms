import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { notes } from '@/db/schema'
import { openLesson } from '@/server/queries/enrollment'
import { invalid, ok, refused, type Actor, type MessageKey, type Result } from './operation'

export type Note = typeof notes.$inferSelect

const noteBody = z
  .string()
  .trim()
  .min(1, 'lesson.notes.blank' satisfies MessageKey)
  .max(5000, 'lesson.notes.tooLong' satisfies MessageKey)

const NO_SUCH_PLACE = 'lesson.video.noSuchPlace' satisfies MessageKey

/** Whole seconds into a video. */
export const videoPosition = z
  .number(NO_SUCH_PLACE)
  .int(NO_SUCH_PLACE)
  .min(0, NO_SUCH_PLACE)
  .max(24 * 60 * 60, NO_SUCH_PLACE)

const newNote = z.object({
  lessonId: z.string(),
  body: noteBody,
  /** The moment in the video it is about, or null when it is about the whole lesson. */
  atSeconds: videoPosition.nullable(),
})

/** Writes a note of the actor's own on a lesson they can open. */
export async function addNote(
  actor: Actor,
  input: z.input<typeof newNote>,
  now: string,
): Promise<Result<Note>> {
  const lesson = await openLesson(actor, input.lessonId, now)
  if (!lesson) return refused({ code: 'not_found' })
  const parsed = newNote.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { body, atSeconds } = parsed.data
  const [note] = await getDb()
    .insert(notes)
    .values({
      orgId: actor.orgId,
      userId: actor.id,
      lessonId: lesson.id,
      atSeconds,
      body,
      createdAt: now,
    })
    .returning()
  return ok(note!)
}

/** One note of the actor's own, in the lesson it was said to be in. */
const myNote = (actor: Actor, lessonId: string, noteId: string) =>
  and(eq(notes.id, noteId), eq(notes.userId, actor.id), eq(notes.lessonId, lessonId))

const GONE = {
  code: 'not_found',
  message: 'lesson.notes.gone' satisfies MessageKey,
} as const

const changedNote = z.object({ lessonId: z.string(), noteId: z.string(), body: noteBody })

/** Changes what a note of the actor's own says, and nothing else about it. */
export async function updateNote(
  actor: Actor,
  input: z.input<typeof changedNote>,
  now: string,
): Promise<Result<Note>> {
  const lesson = await openLesson(actor, input.lessonId, now)
  if (!lesson) return refused({ code: 'not_found' })
  const parsed = changedNote.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { noteId, body } = parsed.data
  const [note] = await getDb()
    .update(notes)
    .set({ body })
    .where(myNote(actor, lesson.id, noteId))
    .returning()
  return note ? ok(note) : refused(GONE)
}

/** Deletes a note of the actor's own, and answers with what it was. */
export async function deleteNote(
  actor: Actor,
  input: { lessonId: string; noteId: string },
  now: string,
): Promise<Result<Note>> {
  const lesson = await openLesson(actor, input.lessonId, now)
  if (!lesson) return refused({ code: 'not_found' })
  const [note] = await getDb()
    .delete(notes)
    .where(myNote(actor, lesson.id, input.noteId))
    .returning()
  return note ? ok(note) : refused(GONE)
}
