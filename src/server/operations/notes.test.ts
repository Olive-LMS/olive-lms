// @vitest-environment node
import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { courses, notes, units } from '@/db/schema'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { addNote, deleteNote, updateNote, type Note } from './notes'
import type { Actor, Result } from './operation'

vi.mock('@/db/client', () => import('@/test/db'))

// Nothing here is signed in, sends a form or answers a request.
const NOW = '2026-05-21T23:47:13.000Z'
const LESSON = 'lsn_psy101_6_2'

let carl: Actor
let donna: Actor
const add = (input: Partial<Parameters<typeof addNote>[1]>, actor = carl, now = NOW) =>
  addNote(actor, { lessonId: LESSON, body: 'Persona or shadow?', atSeconds: 613, ...input }, now)
const everyNote = () => getDb().select().from(notes)
/** Every note by its id, because an update can move a row. */
const byId = async () => new Map((await everyNote()).map((note): [string, Note] => [note.id, note]))
const written = (result: Result<Note>): Note => {
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.refusal)}`)
  return result.value
}

beforeAll(migrateDatabase)
beforeEach(async () => {
  await emptyDatabase()
  await loadDemo(getDb())
  const people = await getDb().query.users.findMany()
  carl = people.find((p) => p.id === 'usr_carl')!
  donna = people.find((p) => p.id === 'usr_donna')!
})

describe('adding a note', () => {
  it('writes it as the actor, at the moment it was given', async () => {
    const before = await everyNote()
    const note = written(await add({}))
    expect(note).toEqual({
      id: note.id,
      orgId: carl.orgId,
      userId: 'usr_carl',
      lessonId: LESSON,
      atSeconds: 613,
      body: 'Persona or shadow?',
      createdAt: NOW,
    })
    expect(await everyNote()).toEqual([...before, note])
  })

  it('tells the start of the video from the whole lesson', async () => {
    expect(written(await add({ atSeconds: 0 })).atSeconds).toBe(0)
    expect(written(await add({ atSeconds: null })).atSeconds).toBeNull()
  })

  it('keeps what was written without the space around it', async () => {
    expect(written(await add({ body: '\n  Anima,\n  animus \t' })).body).toBe('Anima,\n  animus')
  })

  it.each([
    ['nothing but space', { body: ' \n\t ' }, { message: 'lesson.notes.blank' }],
    [
      'too much',
      { body: 'x'.repeat(5001) },
      { message: 'lesson.notes.tooLong', values: { maximum: 5000 } },
    ],
    ['a moment before the video', { atSeconds: -1 }, { message: 'lesson.video.noSuchPlace' }],
    ['a moment past a day', { atSeconds: 86_401 }, { message: 'lesson.video.noSuchPlace' }],
    ['part of a second', { atSeconds: 61.5 }, { message: 'lesson.video.noSuchPlace' }],
    ['a moment that is no number', { atSeconds: NaN }, { message: 'lesson.video.noSuchPlace' }],
  ])('refuses %s, and writes nothing', async (_what, input, why) => {
    const before = await everyNote()
    expect(await add(input)).toMatchObject({ ok: false, refusal: { code: 'invalid', ...why } })
    expect(await everyNote()).toEqual(before)
  })
})

const GONE = {
  ok: false,
  refusal: { code: 'not_found', message: 'lesson.notes.gone' },
}

describe('changing a note', () => {
  const change = (input: Partial<Parameters<typeof updateNote>[1]> = {}, actor = donna) =>
    updateNote(actor, { lessonId: LESSON, noteId: 'note_donna_4', body: 'Anima?', ...input }, NOW)

  it('changes what it says, and nothing else', async () => {
    const before = await byId()
    const note = written(await change({ body: '\n Anima?\n  Or animus? ' }))
    expect(note).toEqual({ ...before.get('note_donna_4'), body: 'Anima?\n  Or animus?' })
    expect(await byId()).toEqual(before.set(note.id, note))
  })

  it.each([
    ['nothing but space', ' \n\t ', { message: 'lesson.notes.blank' }],
    ['too much', 'x'.repeat(5001), { message: 'lesson.notes.tooLong', values: { maximum: 5000 } }],
  ])('refuses %s, and writes nothing', async (_what, body, why) => {
    const before = await byId()
    expect(await change({ body })).toEqual({ ok: false, refusal: { code: 'invalid', ...why } })
    expect(await byId()).toEqual(before)
  })

  it('finds only the actor’s own, in the lesson it is in', async () => {
    const before = await byId()
    expect(await change({}, carl)).toEqual(GONE)
    expect(await change({ noteId: 'note_nowhere' })).toEqual(GONE)
    expect(await change({ lessonId: 'lsn_psy101_6_1' })).toEqual(GONE)
    expect(await byId()).toEqual(before)
  })
})

describe('deleting a note', () => {
  const drop = (input: Partial<Parameters<typeof deleteNote>[1]> = {}, actor = donna) =>
    deleteNote(actor, { lessonId: LESSON, noteId: 'note_donna_4', ...input }, NOW)

  it('removes that one, and answers with what it was', async () => {
    const before = await byId()
    expect(written(await drop())).toEqual(before.get('note_donna_4'))
    before.delete('note_donna_4')
    expect(await byId()).toEqual(before)
    expect(await drop()).toEqual(GONE)
  })

  it('finds only the actor’s own, in the lesson it is in', async () => {
    const before = await byId()
    expect(await drop({}, carl)).toEqual(GONE)
    expect(await drop({ noteId: 'note_nowhere' })).toEqual(GONE)
    expect(await drop({ lessonId: 'lsn_psy101_6_1' })).toEqual(GONE)
    expect(await byId()).toEqual(before)
  })
})

describe('a lesson the actor cannot open', () => {
  /** Every one answers alike, whatever else is wrong with the input. */
  const isUnknown = async (input: Parameters<typeof add>[0], actor = carl) => {
    const before = await everyNote()
    for (const body of ['Persona or shadow?', '']) {
      const where = { lessonId: LESSON, ...input }
      for (const result of [
        await add({ body, ...input }, actor),
        await updateNote(actor, { ...where, noteId: 'note_carl_1', body }, NOW),
        await deleteNote(actor, { ...where, noteId: 'note_carl_1' }, NOW),
      ]) {
        expect(result).toEqual({ ok: false, refusal: { code: 'not_found' } })
      }
    }
    expect(await everyNote()).toEqual(before)
  }

  it('does not exist for them, and neither does one that never did', async () => {
    await isUnknown({ lessonId: 'lsn_nowhere' })
    await isUnknown({ lessonId: 'lsn_mat201_1_1' }) // Carl takes one course, not this one.
    await isUnknown({ lessonId: 'lsn_psy101_8_1' }) // Waits for the unit before it.
  })

  it('does not exist for its students while its course is a draft', async () => {
    await getDb().update(courses).set({ publishedAt: null }).where(eq(courses.id, 'crs_psy101'))
    await isUnknown({})
  })

  it('exists from the moment it opens', async () => {
    await getDb()
      .update(units)
      .set({ releaseKind: 'onDate', releaseAt: NOW, releaseAfterUnitId: null })
      .where(eq(units.id, 'unit_psy101_6'))
    expect((await add({}, carl, '2026-05-21T23:47:12.999Z')).ok).toBe(false)
    expect((await add({}, carl, NOW)).ok).toBe(true)
  })
})
