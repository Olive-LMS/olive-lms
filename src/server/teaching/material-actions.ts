'use server'

import { and, eq } from 'drizzle-orm'
import { isDuplicate } from '@/db/errors'
import { lessonBlocks, transcriptCues } from '@/db/schema'
import type { FormState } from '@/lib/form-state'
import { parseTranscript } from '@/lib/transcript'
import { field, refuse, saved } from '../form'
import { requireTaughtCourse } from './access'
import { blocksOf, fileProblem, readBlock } from './material'
import { editOutline, GONE, lessonIn, moved, number } from './outline'

export async function addBlock(_previous: FormState, form: FormData): Promise<FormState> {
  const { user, course } = await requireTaughtCourse(form.get('courseId'))
  const content = readBlock(form)
  if (typeof content === 'string') return refuse(content)
  try {
    return await editOutline(course.id, async (tx) => {
      const lesson = await lessonIn(tx, course.id, field(form, 'lessonId'))
      if (!lesson) return refuse(GONE)
      const problem = await fileProblem(tx, user, course.id, content)
      if (problem) return refuse(problem)
      const siblings = await blocksOf(tx, lesson.id)
      await tx.insert(lessonBlocks).values({
        orgId: course.orgId,
        lessonId: lesson.id,
        ordinal: (siblings.at(-1)?.ordinal ?? 0) + 1,
        ...content,
      })
      return saved('Added to the lesson.')
    })
  } catch (error) {
    if (isDuplicate(error))
      return refuse('This lesson already has a video. Put this one in another.')
    throw error
  }
}

/** Refuses when somebody else has saved the block since this form was opened. */
export async function updateBlock(_previous: FormState, form: FormData): Promise<FormState> {
  const { user, course } = await requireTaughtCourse(form.get('courseId'))
  const content = readBlock(form)
  if (typeof content === 'string') return refuse(content)
  return editOutline(course.id, async (tx) => {
    const lesson = await lessonIn(tx, course.id, field(form, 'lessonId'))
    const blocks = lesson ? await blocksOf(tx, lesson.id) : []
    const block = blocks.find((b) => b.id === field(form, 'blockId') && b.kind === content.kind)
    if (!block) return refuse(GONE)
    if (String(block.version) !== field(form, 'version')) {
      return refuse(
        'Someone else has changed this since you opened it. Copy your text, then reload.',
      )
    }
    const problem = await fileProblem(tx, user, course.id, content, block.fileId)
    if (problem) return refuse(problem)
    const { kind: _same, ...changes } = content
    await tx
      .update(lessonBlocks)
      .set({ ...changes, version: block.version + 1 })
      .where(eq(lessonBlocks.id, block.id))
    return saved('Saved.')
  })
}

export async function moveBlock(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  return editOutline(course.id, async (tx) => {
    const lesson = await lessonIn(tx, course.id, field(form, 'lessonId'))
    if (!lesson) return refuse(GONE)
    const ids = (await blocksOf(tx, lesson.id)).map((b) => b.id)
    const next = moved(ids, field(form, 'blockId'), field(form, 'direction'))
    if (!next) return refuse('That can’t move any further.')
    await number(tx, lessonBlocks, next)
    return saved('Moved.')
  })
}

/** A video takes its transcript with it: the times in it are into that video. */
export async function deleteBlock(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  return editOutline(course.id, async (tx) => {
    const lesson = await lessonIn(tx, course.id, field(form, 'lessonId'))
    if (!lesson) return refuse(GONE)
    const [gone] = await tx
      .delete(lessonBlocks)
      .where(and(eq(lessonBlocks.id, field(form, 'blockId')), eq(lessonBlocks.lessonId, lesson.id)))
      .returning()
    if (!gone) return refuse(GONE)
    if (gone.kind === 'video') {
      await tx.delete(transcriptCues).where(eq(transcriptCues.lessonId, lesson.id))
    }
    await number(
      tx,
      lessonBlocks,
      (await blocksOf(tx, lesson.id)).map((b) => b.id),
    )
    return saved('Deleted.')
  })
}

/** Replaces the whole transcript. An empty one removes it. */
export async function saveTranscript(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const typed = field(form, 'transcript')
  if (typed.length > 500_000) return refuse('That transcript is too long.')
  const cues = parseTranscript(typed)
  if (!cues) return refuse('Begin each line with a time, like 1:05, or paste a caption file.')
  return editOutline(course.id, async (tx) => {
    const lesson = await lessonIn(tx, course.id, field(form, 'lessonId'))
    if (!lesson) return refuse(GONE)
    if (!(await blocksOf(tx, lesson.id)).some((b) => b.kind === 'video')) return refuse(GONE)
    await tx.delete(transcriptCues).where(eq(transcriptCues.lessonId, lesson.id))
    // In batches, because Postgres takes a limited number of values at once.
    for (let i = 0; i < cues.length; i += 1000) {
      await tx
        .insert(transcriptCues)
        .values(
          cues
            .slice(i, i + 1000)
            .map((cue) => ({ orgId: course.orgId, lessonId: lesson.id, ...cue })),
        )
    }
    return saved(cues.length > 0 ? 'Transcript saved.' : 'Transcript removed.')
  })
}
