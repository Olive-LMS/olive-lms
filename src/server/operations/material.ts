import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import type { Database } from '@/db/client'
import { lessonBlocks, transcriptCues } from '@/db/schema'
import type { LessonBlockContent, RichText } from '@/fixtures/types'
import { getEnv } from '@/lib/env'
import { IMAGE_TYPES } from '@/lib/files'
import { readRichText, type RichTextProblem } from '@/lib/rich-text'
import { parseTranscript } from '@/lib/transcript'
import { parseVideoLink, webAddress } from '@/lib/video-link'
import { claimFiles } from '@/server/files/files'
import { taughtCourse } from '@/server/queries/taught-courses'
import {
  invalid,
  ok,
  refused,
  type Actor,
  type MessageKey,
  type Refusal,
  type Result,
} from './operation'
import { direction, editOutline, GONE, lessonIn, moved, number } from './outline'

export type Block = typeof lessonBlocks.$inferSelect
export type Cue = typeof transcriptCues.$inferSelect

/** A block as it was typed. `readBlock` decides whether it can be kept. */
const typedBlock = z.discriminatedUnion(
  'kind',
  [
    /** Formatted text, as a document or as the JSON an editor sends for one, or null. */
    z.object({ kind: z.literal('text'), doc: z.custom<RichText | string>().nullable() }),
    z.object({ kind: z.literal('video'), url: z.string() }),
    z.object({ kind: z.literal('embed'), url: z.string(), title: z.string().trim() }),
    z.object({ kind: z.literal('image'), fileId: z.string(), alt: z.string().trim() }),
    z.object({ kind: z.literal('file'), fileId: z.string(), title: z.string().trim() }),
  ],
  'material.kind' satisfies MessageKey,
)

export type BlockInput = z.input<typeof typedBlock>

const UNREADABLE = {
  tooLong: 'material.text.tooLong',
  badLink: 'material.text.badLink',
  malformed: 'material.text.unreadable',
} as const satisfies Record<RichTextProblem, MessageKey>

/** What a block holds once it has been checked, or the message that says why it cannot be saved. */
function readBlock(typed: z.output<typeof typedBlock>): LessonBlockContent | MessageKey {
  switch (typed.kind) {
    case 'text': {
      const read = readRichText(typed.doc ?? '')
      if (!read.ok) return UNREADABLE[read.problem]
      return read.doc ? { kind: 'text', data: { doc: read.doc } } : 'material.text.blank'
    }
    case 'video': {
      const video = parseVideoLink(typed.url)
      return video ? { kind: 'video', data: { url: video.url } } : 'material.video.badLink'
    }
    case 'embed': {
      const { title } = typed
      const url = webAddress(typed.url)
      if (!url) return 'material.embed.badAddress'
      // Framed, a page of this site could be driven by whoever wrote the lesson
      // as the student reading it.
      if (url.host === new URL(getEnv().APP_URL).host) return 'material.embed.ownSite'
      if (title === '' || title.length > 200) return 'material.label'
      return { kind: 'embed', data: { url: url.href, title } }
    }
    case 'image': {
      const { fileId, alt } = typed
      if (!fileId) return 'material.image.required'
      if (alt === '' || alt.length > 500) {
        return 'material.image.description'
      }
      return { kind: 'image', fileId, data: { alt } }
    }
    case 'file': {
      const { fileId, title } = typed
      if (!fileId) return 'material.file.required'
      if (title === '' || title.length > 200) return 'material.label'
      return { kind: 'file', fileId, data: { title } }
    }
  }
}

const block = typedBlock.transform((typed, context) => {
  const content = readBlock(typed)
  if (typeof content !== 'string') return content
  context.addIssue(content)
  return z.NEVER
})

const blocksOf = (tx: Database, lessonId: string) =>
  tx
    .select()
    .from(lessonBlocks)
    .where(eq(lessonBlocks.lessonId, lessonId))
    .orderBy(asc(lessonBlocks.ordinal), asc(lessonBlocks.id))

/** Why this block's file cannot be used, or null when it can or there is none. */
async function fileProblem(
  tx: Database,
  actor: Actor,
  courseId: string,
  content: LessonBlockContent,
  currentFileId?: string | null,
): Promise<Refusal | null> {
  if (!('fileId' in content) || content.fileId === currentFileId) return null
  const course = { ownerKind: 'course', courseId } as const
  const claimed = await claimFiles(tx, actor, course, [content.fileId])
  if (!claimed) {
    return { code: 'not_found', message: 'material.uploadGone' satisfies MessageKey }
  }
  if (content.kind !== 'image' || IMAGE_TYPES.includes(claimed[0]!.contentType)) return null
  return { code: 'conflict', message: 'material.image.notShown' satisfies MessageKey }
}

const newBlock = z.object({ courseId: z.string(), lessonId: z.string(), block })

/** Adds a block at the end of a lesson, in a course the actor teaches. */
export async function addBlock(
  actor: Actor,
  input: z.input<typeof newBlock>,
  now: string,
): Promise<Result<Block>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = newBlock.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { lessonId, block: content } = parsed.data

  return editOutline(course.id, async (tx): Promise<Result<Block>> => {
    const lesson = await lessonIn(tx, course.id, lessonId)
    if (!lesson) return refused(GONE)
    const problem = await fileProblem(tx, actor, course.id, content)
    if (problem) return refused(problem)
    const siblings = await blocksOf(tx, lesson.id)
    if (content.kind === 'video' && siblings.some((b) => b.kind === 'video')) {
      return refused({ code: 'conflict', message: 'material.video.onlyOne' satisfies MessageKey })
    }
    const [added] = await tx
      .insert(lessonBlocks)
      .values({
        orgId: course.orgId,
        lessonId: lesson.id,
        ordinal: (siblings.at(-1)?.ordinal ?? 0) + 1,
        ...content,
        createdAt: now,
      })
      .returning()
    return ok(added!)
  })
}

const WHICH_VERSION = 'material.whichVersion' satisfies MessageKey

const changedBlock = newBlock.extend({
  blockId: z.string(),
  /** The one the actor was looking at, so that a newer one is not saved over. */
  version: z.number(WHICH_VERSION).int(WHICH_VERSION).min(1, WHICH_VERSION),
})

/**
 * Changes what a block holds, and neither its kind nor its place. Refuses when
 * it has been saved since the version the actor was looking at.
 */
export async function updateBlock(
  actor: Actor,
  input: z.input<typeof changedBlock>,
  _now: string,
): Promise<Result<Block>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = changedBlock.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { lessonId, blockId, version, block: content } = parsed.data

  return editOutline(course.id, async (tx): Promise<Result<Block>> => {
    const lesson = await lessonIn(tx, course.id, lessonId)
    const blocks = lesson ? await blocksOf(tx, lesson.id) : []
    const current = blocks.find((b) => b.id === blockId && b.kind === content.kind)
    if (!current) return refused(GONE)
    if (current.version !== version) {
      return refused({ code: 'conflict', message: 'material.changedSince' satisfies MessageKey })
    }
    const problem = await fileProblem(tx, actor, course.id, content, current.fileId)
    if (problem) return refused(problem)
    const { kind: _same, ...changes } = content
    const [changed] = await tx
      .update(lessonBlocks)
      .set({ ...changes, version: current.version + 1 })
      .where(eq(lessonBlocks.id, current.id))
      .returning()
    return ok(changed!)
  })
}

const movedBlock = z.object({
  courseId: z.string(),
  lessonId: z.string(),
  blockId: z.string(),
  direction,
})

/** Moves a block one place up or down its lesson. */
export async function moveBlock(
  actor: Actor,
  input: z.input<typeof movedBlock>,
  _now: string,
): Promise<Result<Block>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = movedBlock.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)

  return editOutline(course.id, async (tx): Promise<Result<Block>> => {
    const lesson = await lessonIn(tx, course.id, parsed.data.lessonId)
    const siblings = lesson ? await blocksOf(tx, lesson.id) : []
    const current = siblings.find((b) => b.id === parsed.data.blockId)
    if (!current) return refused(GONE)
    const ids = siblings.map((b) => b.id)
    const next = moved(ids, current.id, parsed.data.direction)
    if (!next)
      return refused({ code: 'conflict', message: 'material.atTheEnd' satisfies MessageKey })
    await number(tx, lessonBlocks, next)
    return ok({ ...current, ordinal: next.indexOf(current.id) + 1 })
  })
}

/**
 * Deletes a block, and answers with what it was. A video takes its transcript
 * with it: the times in it are into that video.
 */
export async function deleteBlock(
  actor: Actor,
  input: { courseId: string; lessonId: string; blockId: string },
  _now: string,
): Promise<Result<Block>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })

  return editOutline(course.id, async (tx): Promise<Result<Block>> => {
    const lesson = await lessonIn(tx, course.id, input.lessonId)
    if (!lesson) return refused(GONE)
    const [gone] = await tx
      .delete(lessonBlocks)
      .where(and(eq(lessonBlocks.id, input.blockId), eq(lessonBlocks.lessonId, lesson.id)))
      .returning()
    if (!gone) return refused(GONE)
    if (gone.kind === 'video') {
      await tx.delete(transcriptCues).where(eq(transcriptCues.lessonId, lesson.id))
    }
    await number(
      tx,
      lessonBlocks,
      (await blocksOf(tx, lesson.id)).map((b) => b.id),
    )
    return ok(gone)
  })
}

const newTranscript = z.object({
  courseId: z.string(),
  lessonId: z.string(),
  /** A caption file's contents, or lines that each begin with a time. */
  transcript: z
    .string()
    .trim()
    .max(500_000, 'material.transcript.tooLong' satisfies MessageKey)
    .transform((typed, context) => {
      const cues = parseTranscript(typed)
      if (cues) return cues
      context.addIssue('material.transcript.noTimes' satisfies MessageKey)
      return z.NEVER
    }),
})

/**
 * Replaces the whole transcript of a lesson's video, and answers with its
 * lines. An empty one removes it.
 */
export async function saveTranscript(
  actor: Actor,
  input: z.input<typeof newTranscript>,
  _now: string,
): Promise<Result<Cue[]>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = newTranscript.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { lessonId, transcript } = parsed.data

  return editOutline(course.id, async (tx): Promise<Result<Cue[]>> => {
    const lesson = await lessonIn(tx, course.id, lessonId)
    if (!lesson) return refused(GONE)
    if (!(await blocksOf(tx, lesson.id)).some((b) => b.kind === 'video')) return refused(GONE)
    await tx.delete(transcriptCues).where(eq(transcriptCues.lessonId, lesson.id))
    const saved: Cue[] = []
    // In batches, because Postgres takes a limited number of values at once.
    for (let i = 0; i < transcript.length; i += 1000) {
      const batch = transcript
        .slice(i, i + 1000)
        .map((cue) => ({ orgId: course.orgId, lessonId: lesson.id, ...cue }))
      saved.push(...(await tx.insert(transcriptCues).values(batch).returning()))
    }
    return ok(saved)
  })
}
