// @vitest-environment node
import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { courses, notes, units } from '@/db/schema'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { addNote, type Note } from './notes'
import type { Actor, Result } from './operation'

vi.mock('@/db/client', () => import('@/test/db'))

// Nothing here is signed in, sends a form or answers a request.
const NOW = '2026-05-21T23:47:13.000Z'
const LESSON = 'lsn_psy101_6_2'

let carl: Actor
const add = (input: Partial<Parameters<typeof addNote>[1]>, actor = carl, now = NOW) =>
  addNote(actor, { lessonId: LESSON, body: 'Persona or shadow?', atSeconds: 613, ...input }, now)
const everyNote = () => getDb().select().from(notes)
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
    ['nothing but space', { body: ' \n\t ' }, 'Write something first.'],
    ['too much', { body: 'x'.repeat(5001) }, 'Keep a note under 5,000 characters.'],
    ['a moment before the video', { atSeconds: -1 }, expect.any(String)],
    ['a moment past a day', { atSeconds: 86_401 }, expect.any(String)],
    ['part of a second', { atSeconds: 61.5 }, expect.any(String)],
    ['a moment that is no number', { atSeconds: NaN }, expect.any(String)],
  ])('refuses %s, and writes nothing', async (_what, input, message) => {
    const before = await everyNote()
    expect(await add(input)).toEqual({ ok: false, refusal: { code: 'invalid', message } })
    expect(await everyNote()).toEqual(before)
  })
})

describe('a lesson the actor cannot open', () => {
  /** Every one answers alike, whatever else is wrong with the input. */
  const isUnknown = async (input: Parameters<typeof add>[0], actor = carl) => {
    const before = await everyNote()
    for (const body of ['Persona or shadow?', '']) {
      expect(await add({ body, ...input }, actor)).toEqual({
        ok: false,
        refusal: { code: 'not_found' },
      })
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
