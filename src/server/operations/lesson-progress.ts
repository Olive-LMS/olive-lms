import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { lessonProgress } from '@/db/schema'
import { openLesson } from '@/server/queries/enrollment'
import { videoPosition } from './notes'
import { invalid, ok, refused, type Actor, type Result } from './operation'

export type LessonProgress = typeof lessonProgress.$inferSelect

/** One row for each person and lesson, whichever of these writes it first. */
const ONE_EACH = [lessonProgress.userId, lessonProgress.lessonId]

/** Records that the actor says they have finished a lesson they can open. */
export async function completeLesson(
  actor: Actor,
  input: { lessonId: string },
  now: string,
): Promise<Result<LessonProgress>> {
  const lesson = await openLesson(actor, input.lessonId, now)
  if (!lesson) return refused({ code: 'not_found' })
  const done = { completedAt: now, updatedAt: now }
  const [progress] = await getDb()
    .insert(lessonProgress)
    .values({ orgId: actor.orgId, userId: actor.id, lessonId: lesson.id, ...done })
    .onConflictDoUpdate({ target: ONE_EACH, set: done })
    .returning()
  return ok(progress!)
}

/**
 * Undoes `completeLesson`. A unit that opened because of it closes again.
 * Answers with null when the actor had nothing recorded for the lesson.
 */
export async function reopenLesson(
  actor: Actor,
  input: { lessonId: string },
  now: string,
): Promise<Result<LessonProgress | null>> {
  const lesson = await openLesson(actor, input.lessonId, now)
  if (!lesson) return refused({ code: 'not_found' })
  const [progress] = await getDb()
    .update(lessonProgress)
    .set({ completedAt: null, updatedAt: now })
    .where(and(eq(lessonProgress.userId, actor.id), eq(lessonProgress.lessonId, lesson.id)))
    .returning()
  return ok(progress ?? null)
}

const place = z.object({ lessonId: z.string(), seconds: videoPosition })

/** Remembers how far into a lesson's video the actor is. */
export async function savePosition(
  actor: Actor,
  input: z.input<typeof place>,
  now: string,
): Promise<Result<LessonProgress>> {
  const lesson = await openLesson(actor, input.lessonId, now)
  if (!lesson) return refused({ code: 'not_found' })
  const parsed = place.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const at = { positionSeconds: parsed.data.seconds, updatedAt: now }
  const [progress] = await getDb()
    .insert(lessonProgress)
    .values({ orgId: actor.orgId, userId: actor.id, lessonId: lesson.id, ...at })
    .onConflictDoUpdate({ target: ONE_EACH, set: at })
    .returning()
  return ok(progress!)
}
