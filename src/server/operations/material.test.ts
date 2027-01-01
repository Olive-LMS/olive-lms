// @vitest-environment node
import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { files, lessonBlocks, transcriptCues } from '@/db/schema'
import type { RichText } from '@/fixtures/types'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import {
  addBlock,
  deleteBlock,
  moveBlock,
  saveTranscript,
  updateBlock,
  type Block,
  type BlockInput,
} from './material'
import type { Actor, MessageKey, MessageValues, Refusal, Result } from './operation'

vi.mock('@/db/client', () => import('@/test/db'))
// What the address of this site is decides which pages are another site's.
vi.mock('@/lib/env', () => ({ getEnv: () => ({ APP_URL: 'https://olive.example' }) }))

const NOW = '2026-05-21T23:47:13.000Z'
const PSY = 'crs_psy101'
const LESSON = 'lsn_psy101_6_2' // A video with a transcript, then text.
const VIDEO = 'blk_psy101_6_2_1'
const TEXT = 'blk_psy101_6_2_2'
const EMPTY = 'lsn_psy101_1_1'
const THEIRS = 'lsn_mat201_1_1' // In a course Maya does not teach.

const doc = (text: string): RichText => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})
const HELLO: BlockInput = { kind: 'text', doc: doc('Hello') }

let maya: Actor
let carl: Actor // A student in PSY.

type At = { courseId?: string; lessonId?: string; blockId?: string }
const add = (block: BlockInput = HELLO, at: At = {}, actor = maya) =>
  addBlock(actor, { courseId: PSY, lessonId: LESSON, block, ...at }, NOW)
const change = (block: BlockInput = HELLO, at: At & { version?: number } = {}, actor = maya) =>
  updateBlock(
    actor,
    { courseId: PSY, lessonId: LESSON, blockId: TEXT, version: 1, block, ...at },
    NOW,
  )
const move = (direction: 'up' | 'down' = 'up', at: At = {}, actor = maya) =>
  moveBlock(actor, { courseId: PSY, lessonId: LESSON, blockId: TEXT, direction, ...at }, NOW)
const drop = (at: At = {}, actor = maya) =>
  deleteBlock(actor, { courseId: PSY, lessonId: LESSON, blockId: TEXT, ...at }, NOW)
const transcribe = (transcript: string, at: At = {}, actor = maya) =>
  saveTranscript(actor, { courseId: PSY, lessonId: LESSON, transcript, ...at }, NOW)

const upload = async (contentType = 'application/pdf', by = 'usr_maya', courseId = PSY) => {
  const [file] = await getDb()
    .insert(files)
    .values({ orgId: maya.orgId, uploadedBy: by, courseId, name: 'a', contentType, size: 5 })
    .returning()
  return file!.id
}
const everyBlock = () => getDb().select().from(lessonBlocks).orderBy(lessonBlocks.id)
const byId = async () =>
  new Map((await everyBlock()).map((block): [string, Block] => [block.id, block]))
const everyCue = () => getDb().select().from(transcriptCues).orderBy(transcriptCues.id)
const order = async () =>
  (
    await getDb()
      .select()
      .from(lessonBlocks)
      .where(eq(lessonBlocks.lessonId, LESSON))
      .orderBy(lessonBlocks.ordinal)
  ).map((b) => [b.ordinal, b.id])
const written = <T>(result: Result<T>): T => {
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.refusal)}`)
  return result.value
}
const refuses = async (refusal: Refusal, attempt: () => Promise<Result<unknown>>) => {
  const before = [await everyBlock(), await everyCue()]
  expect(await attempt()).toEqual({ ok: false, refusal })
  expect([await everyBlock(), await everyCue()]).toEqual(before)
}
const GONE: Refusal = {
  code: 'not_found',
  message: 'outline.gone',
}

beforeAll(migrateDatabase)
beforeEach(async () => {
  await emptyDatabase()
  await loadDemo(getDb())
  const people = await getDb().query.users.findMany()
  maya = people.find((p) => p.id === 'usr_maya')!
  carl = people.find((p) => p.id === 'usr_carl')!
  // Out of step with how many there are, as an import can leave it.
  await getDb().update(lessonBlocks).set({ ordinal: 6 }).where(eq(lessonBlocks.id, TEXT))
})

describe('adding a block', () => {
  it('puts it last in the lesson, and changes no other', async () => {
    const before = await byId()
    const block = written(await add())
    expect(block).toEqual({
      id: block.id,
      orgId: maya.orgId,
      lessonId: LESSON,
      ordinal: 7,
      kind: 'text',
      data: { doc: doc('Hello') },
      fileId: null,
      version: 1,
      createdAt: NOW,
    })
    expect(await byId()).toEqual(before.set(block.id, block))
  })

  it('keeps what each kind needs, tidied', async () => {
    const [picture, pdf] = [await upload('image/webp'), await upload()]
    const kept = async (block: BlockInput) => {
      const { data, fileId } = written(await add(block, { lessonId: EMPTY }))
      return [data, fileId]
    }
    expect(await kept({ kind: 'video', url: 'https://youtu.be/dQw4w9WgXcQ?si=x' })).toEqual([
      { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
      null,
    ])
    expect(
      await kept({ kind: 'embed', url: ' https://example.com/map ', title: ' A map ' }),
    ).toEqual([{ url: 'https://example.com/map', title: 'A map' }, null])
    expect(await kept({ kind: 'image', fileId: picture, alt: ' A couch\n' })).toEqual([
      { alt: 'A couch' },
      picture,
    ])
    expect(await kept({ kind: 'file', fileId: pdf, title: ' Reading ' })).toEqual([
      { title: 'Reading' },
      pdf,
    ])
  })

  it('refuses a second video', () =>
    refuses({ code: 'conflict', message: 'material.video.onlyOne' }, () =>
      add({ kind: 'video', url: 'https://vimeo.com/76979871' }),
    ))
})

describe('a block that is wrong in itself', () => {
  const page = { kind: 'embed', url: 'https://example.com', title: 'A map' } as const
  const TEXT_FIRST = 'material.text.blank'
  const ADDRESS = 'material.embed.badAddress'
  const LABEL = 'material.label'
  const DESCRIBE = 'material.image.description'
  const script = { type: 'doc', content: [{ type: 'script' }] }
  it.each<[string, BlockInput, MessageKey]>([
    ['empty text', { kind: 'text', doc: doc(' ') }, TEXT_FIRST],
    ['no text', { kind: 'text', doc: null }, TEXT_FIRST],
    ['text that holds a script', { kind: 'text', doc: script }, 'material.text.unreadable'],
    [
      'text over the limit',
      { kind: 'text', doc: doc('a'.repeat(200_000)) },
      'material.text.tooLong',
    ],
    [
      'text linked to a telephone',
      {
        kind: 'text',
        doc: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'me', marks: [{ type: 'link', attrs: { href: 'tel:1' } }] },
              ],
            },
          ],
        },
      },
      'material.text.badLink',
    ],
    [
      'an editor’s JSON cut off',
      { kind: 'text', doc: '{"type":"doc"' },
      'material.text.unreadable',
    ],
    ['a page as a video', { kind: 'video', url: 'https://example.com' }, 'material.video.badLink'],
    ['a page that is not secure', { ...page, url: 'http://example.com' }, ADDRESS],
    ['a script as a page', { ...page, url: 'javascript:alert(1)' }, ADDRESS],
    // Framed, it would act as the student reading the lesson.
    [
      'a page of this site',
      { ...page, url: 'https://olive.example/teaching' },
      'material.embed.ownSite',
    ],
    ['a page with no title', { ...page, title: ' ' }, LABEL],
    ['a page whose title is too long', { ...page, title: 'x'.repeat(201) }, LABEL],
    ['no picture', { kind: 'image', fileId: '', alt: 'A couch' }, 'material.image.required'],
    ['a picture with no description', { kind: 'image', fileId: 'file_a', alt: ' ' }, DESCRIBE],
    [
      'a picture described at length',
      { kind: 'image', fileId: 'file_a', alt: 'x'.repeat(501) },
      DESCRIBE,
    ],
    ['no file', { kind: 'file', fileId: '', title: 'Reading' }, 'material.file.required'],
    ['a file with no title', { kind: 'file', fileId: 'file_a', title: '' }, LABEL],
    ['a kind there is not', { kind: 'script' } as unknown as BlockInput, 'material.kind'],
  ])('is refused: %s', async (_what, block, message) => {
    await refuses({ code: 'invalid', message }, () => add(block, { lessonId: EMPTY }))
    await refuses({ code: 'invalid', message }, () => change(block))
  })
})

describe('a block’s file', () => {
  it('has to be the actor’s own upload to this course, and in nothing else', async () => {
    const used = await upload()
    written(await add({ kind: 'file', fileId: used, title: 'Reading' }))
    const others = [
      await upload('application/pdf', 'usr_carl'),
      await upload('application/pdf', 'usr_maya', 'crs_soc101'),
      used,
      'file_nowhere',
    ]
    for (const fileId of others) {
      await refuses({ code: 'not_found', message: 'material.uploadGone' }, () =>
        add({ kind: 'file', fileId, title: 'Reading' }),
      )
    }
  })

  it('has to be a picture a browser shows, where a picture is asked for', async () => {
    const fileId = await upload('image/svg+xml')
    await refuses(
      {
        code: 'conflict',
        message: 'material.image.notShown',
      },
      () => add({ kind: 'image', fileId, alt: 'A couch' }),
    )
    expect((await add({ kind: 'file', fileId, title: 'A couch' })).ok).toBe(true)
  })

  it('can stay the same when the rest is changed, or make way for another', async () => {
    const [first, second] = [await upload(), await upload()]
    const block = written(await add({ kind: 'file', fileId: first, title: 'Reading' }))
    const retitle = (fileId: string, version: number) =>
      change({ kind: 'file', fileId, title: 'Chapter 2' }, { blockId: block.id, version })
    expect(written(await retitle(first, 1))).toMatchObject({ fileId: first, version: 2 })
    expect(written(await retitle(second, 2))).toMatchObject({ fileId: second, version: 3 })
  })
})

describe('changing a block', () => {
  it('changes what it holds, and nothing else but its version', async () => {
    const before = await byId()
    const block = written(await change())
    expect(block).toEqual({ ...before.get(TEXT), data: { doc: doc('Hello') }, version: 2 })
    expect(await byId()).toEqual(before.set(TEXT, block))
  })

  it('is refused when it has been saved since, and works from the newer one', async () => {
    written(await change())
    const message = 'material.changedSince'
    await refuses({ code: 'conflict', message }, () => change())
    await refuses({ code: 'conflict', message }, () => change(HELLO, { version: 3 }))
    expect(written(await change(HELLO, { version: 2 })).version).toBe(3)
  })

  it.each([0, 1.5, NaN])('is refused for version %d', (version) =>
    refuses({ code: 'invalid', message: 'material.whichVersion' }, () =>
      change(HELLO, { version }),
    ),
  )

  it('does not turn it into another kind', () =>
    refuses(GONE, () => change(HELLO, { blockId: VIDEO })))
})

describe('moving a block', () => {
  it('trades places with the one beside it, and closes any gap', async () => {
    const block = written(await move())
    expect(await order()).toEqual([
      [1, TEXT],
      [2, VIDEO],
    ])
    expect(block).toEqual((await byId()).get(TEXT))
  })

  it('stops at either end', async () => {
    const STUCK = { code: 'conflict', message: 'material.atTheEnd' } as const
    await refuses(STUCK, () => move('down'))
    await refuses(STUCK, () => move('up', { blockId: VIDEO }))
  })

  it('refuses a direction there is not', () =>
    refuses({ code: 'invalid', message: 'outline.whichWay' }, () => move('sideways' as 'up')))
})

describe('deleting a block', () => {
  it('closes the gap it leaves, and answers with what it was', async () => {
    const added = written(await add())
    const [before, cues] = [await byId(), await everyCue()]
    expect(written(await drop())).toEqual(before.get(TEXT))
    expect(await order()).toEqual([
      [1, VIDEO],
      [2, added.id],
    ])
    expect(await everyCue()).toEqual(cues)
    await refuses(GONE, drop)
  })

  it('takes the transcript with a video, and no other lesson’s', async () => {
    written(await add({ kind: 'video', url: 'https://vimeo.com/76979871' }, { lessonId: EMPTY }))
    const [other] = written(await transcribe('0:07 Elsewhere', { lessonId: EMPTY }))
    written(await drop({ blockId: VIDEO }))
    expect(await everyCue()).toEqual([other])
  })
})

describe('a transcript', () => {
  it('is replaced whole, in the order it is spoken', async () => {
    const cues = written(await transcribe('\n1:05 Two\n  goes on\n0:07 One\n'))
    expect(cues.map(({ atSeconds, text }) => [atSeconds, text])).toEqual([
      [7, 'One'],
      [65, 'Two goes on'],
    ])
    expect(cues[0]).toMatchObject({ lessonId: LESSON, orgId: maya.orgId })
    expect(await everyCue()).toEqual([...cues].sort((a, b) => (a.id < b.id ? -1 : 1)))
  })

  it('is kept whole when it is longer than one write holds', async () => {
    const lines = Array.from(
      { length: 2003 },
      (_, i) => `${Math.floor(i / 60)}:${String(i % 60).padStart(2, '0')} Line ${i}`,
    )
    const cues = written(await transcribe(lines.join('\n')))
    expect(cues.map((cue) => cue.atSeconds)).toEqual(lines.map((_, i) => i))
    expect(await getDb().$count(transcriptCues)).toBe(2003)
  })

  it('is removed by an empty one', async () => {
    expect(await everyCue()).not.toEqual([])
    expect(written(await transcribe(' \n'))).toEqual([])
    expect(await everyCue()).toEqual([])
  })

  it.each<[string, string, MessageKey, MessageValues?]>([
    ['has no times', 'No times here', 'material.transcript.noTimes'],
    [
      'is too long',
      `0:01 ${'x'.repeat(500_000)}`,
      'material.transcript.tooLong',
      { maximum: 500_000 },
    ],
  ])('is refused when it %s', (_what, transcript, message, values) =>
    refuses({ code: 'invalid', message, values }, () => transcribe(transcript)),
  )

  it('needs a video', () => refuses(GONE, () => transcribe('0:07 One', { lessonId: EMPTY })))
})

describe('material the actor may not change', () => {
  const theirs = 'blk_theirs'
  beforeEach(async () => {
    const video = { kind: 'video', data: { url: 'https://vimeo.com/76979871' } } as const
    await getDb()
      .insert(lessonBlocks)
      .values({ id: theirs, orgId: maya.orgId, lessonId: THEIRS, ordinal: 1, ...video })
  })
  const again: BlockInput = { kind: 'video', url: 'https://vimeo.com/1' }

  it('is not found through a course or a lesson of their own', async () => {
    for (const lessonId of [THEIRS, 'lsn_nowhere']) {
      await refuses(GONE, () => add(HELLO, { lessonId }))
      await refuses(GONE, () => transcribe('0:07 One', { lessonId }))
    }
    for (const at of [{ lessonId: THEIRS }, {}]) {
      for (const blockId of [theirs, 'blk_nowhere']) {
        await refuses(GONE, () => change(again, { ...at, blockId }))
        await refuses(GONE, () => move('up', { ...at, blockId }))
        await refuses(GONE, () => drop({ ...at, blockId }))
      }
    }
  })

  it('does not exist in a course they do not teach, whatever else is wrong', async () => {
    const isUnknown = async (at: At, actor: Actor) => {
      for (const block of [again, { ...again, url: '' }]) {
        await refuses({ code: 'not_found' }, () => add(block, at, actor))
        await refuses({ code: 'not_found' }, () => change(block, at, actor))
      }
      await refuses({ code: 'not_found' }, () => move('up', at, actor))
      await refuses({ code: 'not_found' }, () => drop(at, actor))
      await refuses({ code: 'not_found' }, () => transcribe('0:07 One', at, actor))
      await refuses({ code: 'not_found' }, () => transcribe('No times here', at, actor))
    }
    await isUnknown({ courseId: 'crs_mat201', lessonId: THEIRS, blockId: theirs }, maya)
    await isUnknown({ courseId: 'crs_nowhere', lessonId: THEIRS, blockId: theirs }, maya)
    await isUnknown({ blockId: VIDEO }, carl)
  })
})
