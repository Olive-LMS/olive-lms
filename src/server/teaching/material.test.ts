// @vitest-environment node
import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { lessonBlocks, transcriptCues, users } from '@/db/schema'
import { getMaterial } from '@/server/queries/teaching'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import * as material from './material-actions'

vi.mock('@/db/client', () => import('@/test/db'))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`)
  },
  notFound: () => {
    throw new Error('not found')
  },
}))
vi.mock('@/server/clock', () => ({ requestNow: () => '2026-05-20T10:00:00.000Z' }))
vi.mock('@/lib/env', () => ({ getEnv: () => ({ APP_URL: 'https://olive.example' }) }))
vi.mock('@/server/auth/current-user', () => ({
  requireRole: async () => (await getDb().select().from(users).where(eq(users.id, 'usr_maya')))[0],
}))

const PSY = 'crs_psy101'
const LESSON = 'lsn_psy101_6_2' // A video, then text.
const EMPTY = 'lsn_psy101_1_1'
const THEIRS = 'lsn_mat201_1_1' // In a course Maya does not teach.

const doc = (text: string) =>
  JSON.stringify({
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  })

const run = (action: typeof material.addBlock, fields: Record<string, string>) => {
  const form = new FormData()
  for (const [name, value] of Object.entries({ courseId: PSY, ...fields })) form.set(name, value)
  return action({}, form)
}
const blocks = async (lessonId = LESSON) => (await getMaterial(PSY, lessonId))!.blocks

beforeAll(migrateDatabase)
beforeEach(async () => {
  await emptyDatabase()
  await loadDemo(getDb())
})

describe('a lesson’s material', () => {
  it('is added at the end, in every kind', async () => {
    await run(material.addBlock, { lessonId: EMPTY, kind: 'text', doc: doc('Hello') })
    await run(material.addBlock, {
      lessonId: EMPTY,
      kind: 'embed',
      url: 'https://example.com/map',
      title: 'A map',
    })
    await run(material.addBlock, {
      lessonId: EMPTY,
      kind: 'video',
      url: 'https://youtu.be/dQw4w9WgXcQ',
    })
    expect((await blocks(EMPTY)).map((b) => [b.kind, b.data])).toEqual([
      ['text', { doc: JSON.parse(doc('Hello')) }],
      ['embed', { url: 'https://example.com/map', title: 'A map' }],
      ['video', { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }],
    ])
  })

  it('has one video at most', async () => {
    const second = { lessonId: LESSON, kind: 'video', url: 'https://vimeo.com/76979871' }
    expect((await run(material.addBlock, second)).error).toMatch(/already has a video/)
    expect(await blocks()).toHaveLength(2)
  })

  it('refuses what a student could not safely open', async () => {
    const add = (fields: Record<string, string>) =>
      run(material.addBlock, { lessonId: EMPTY, title: 'X', ...fields })
    const unsafe: Record<string, string>[] = [
      { kind: 'embed', url: 'http://example.com' },
      { kind: 'embed', url: 'javascript:alert(1)' },
      // This site, where a framed page would act as the student.
      { kind: 'embed', url: 'https://olive.example/teaching' },
      { kind: 'embed', url: 'https://example.com', title: '' },
      { kind: 'video', url: 'https://example.com' },
      { kind: 'text', doc: doc(' ') },
      { kind: 'script', url: 'https://example.com' },
    ]
    for (const fields of unsafe) {
      expect((await add(fields)).error, JSON.stringify(fields)).toBeTruthy()
    }
    expect(await blocks(EMPTY)).toEqual([])
  })

  it('will not save over an edit made since the form was opened', async () => {
    const [, text] = await blocks()
    const edit = (words: string, version: number) =>
      run(material.updateBlock, {
        lessonId: LESSON,
        blockId: text!.id,
        kind: 'text',
        version: String(version),
        doc: doc(words),
      })
    expect((await edit('First', text!.version)).done).toBeTruthy()
    expect((await edit('Second', text!.version)).error).toMatch(/Someone else/)
    expect(JSON.stringify(await blocks())).toContain('First')
    expect((await edit('Second', text!.version + 1)).done).toBeTruthy()
  })

  it('does not turn a block into another kind', async () => {
    const [video] = await blocks()
    const state = await run(material.updateBlock, {
      lessonId: LESSON,
      blockId: video!.id,
      kind: 'text',
      version: '1',
      doc: doc('Hello'),
    })
    expect(state.error).toMatch(/no longer in this course/)
  })

  it('moves, and closes the gap when one is deleted', async () => {
    const [video, text] = await blocks()
    await run(material.moveBlock, { lessonId: LESSON, blockId: text!.id, direction: 'up' })
    expect((await blocks()).map((b) => b.id)).toEqual([text!.id, video!.id])
    await run(material.deleteBlock, { lessonId: LESSON, blockId: text!.id })
    const [row] = await getDb().select().from(lessonBlocks).where(eq(lessonBlocks.id, video!.id))
    expect(row!.ordinal).toBe(1)
  })

  it('cannot be reached through one’s own course when it is in another', async () => {
    const own = { lessonId: LESSON, direction: 'down' }
    await getDb()
      .insert(lessonBlocks)
      .values({
        id: 'blk_theirs',
        orgId: (await getDb().select().from(users))[0]!.orgId,
        lessonId: THEIRS,
        ordinal: 1,
        kind: 'text',
        data: { doc: JSON.parse(doc('Theirs')) },
      })
    const edit = { kind: 'text', version: '1', doc: doc('Hijacked'), blockId: 'blk_theirs' }
    const attempts = [
      await run(material.addBlock, { lessonId: THEIRS, ...edit }),
      await run(material.updateBlock, { lessonId: THEIRS, ...edit }),
      await run(material.deleteBlock, { lessonId: THEIRS, blockId: 'blk_theirs' }),
      await run(material.saveTranscript, { lessonId: THEIRS, transcript: '0:01 Hijacked' }),
      // A lesson of one's own, and a block of theirs.
      await run(material.updateBlock, { ...own, ...edit }),
      await run(material.deleteBlock, { ...own, blockId: 'blk_theirs' }),
    ]
    for (const { error } of attempts) expect(error).toMatch(/no longer in this course/)
    expect(await getMaterial(PSY, THEIRS)).toBeNull()
    const [row] = await getDb().select().from(lessonBlocks).where(eq(lessonBlocks.id, 'blk_theirs'))
    expect(row).toMatchObject({ version: 1, data: { doc: JSON.parse(doc('Theirs')) } })
  })
})

describe('the transcript', () => {
  const save = (transcript: string, lessonId = LESSON) =>
    run(material.saveTranscript, { lessonId, transcript })

  it('is replaced whole, and reads back as it was typed', async () => {
    await save('0:01 One\n1:00 Two')
    expect((await getMaterial(PSY, LESSON))!.transcript).toBe('0:01 One\n1:00 Two')
    expect((await save('')).done).toBe('Transcript removed.')
    expect((await getMaterial(PSY, LESSON))!.transcript).toBe('')
  })

  it('stays as it was when the new one cannot be read', async () => {
    const before = (await getMaterial(PSY, LESSON))!.transcript
    expect((await save('No times here')).error).toMatch(/time/)
    expect((await getMaterial(PSY, LESSON))!.transcript).toBe(before)
  })

  it('needs a video, and goes when the video does', async () => {
    expect((await save('0:01 One', EMPTY)).error).toBeTruthy()
    const [video] = await blocks()
    await run(material.deleteBlock, { lessonId: LESSON, blockId: video!.id })
    expect(await getDb().$count(transcriptCues, eq(transcriptCues.lessonId, LESSON))).toBe(0)
  })
})
