import { z } from 'zod'
import { getDb } from '@/db/client'
import { notes } from '@/db/schema'
import { openLesson } from '@/server/queries/enrollment'
import { invalid, ok, refused, type Actor, type Result } from './operation'

export type Note = typeof notes.$inferSelect

export const noteBody = z
  .string()
  .trim()
  .min(1, 'Write something first.')
  .max(5000, 'Keep a note under 5,000 characters.')

/** Whole seconds into a video. */
export const videoPosition = z
  .number()
  .int()
  .min(0)
  .max(24 * 60 * 60)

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
  const lesson = await openLesson(actor.id, input.lessonId, now)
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
