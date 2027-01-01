// @vitest-environment node
import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { courses, lessonProgress, units } from '@/db/schema'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { completeLesson, reopenLesson, savePosition } from './lesson-progress'
import type { Actor, Result } from './operation'

vi.mock('@/db/client', () => import('@/test/db'))

const NOW = '2026-05-21T23:47:13.000Z'
const LATER = '2026-05-22T00:03:41.000Z'
const LESSON = 'lsn_psy101_6_2'
const DONNAS = 'prg_donna_lsn_psy101_6_2' // 1638 seconds in, and not complete.

let donna: Actor
let carl: Actor // Takes the same course, with nothing recorded in it.
const everyRow = () => getDb().select().from(lessonProgress).orderBy(lessonProgress.id)
const allBut = async (id: string) => (await everyRow()).filter((row) => row.id !== id)
const written = <T>(result: Result<T>): T => {
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.refusal)}`)
  return result.value
}

beforeAll(migrateDatabase)
beforeEach(async () => {
  await emptyDatabase()
  await loadDemo(getDb())
  const people = await getDb().query.users.findMany()
  donna = people.find((p) => p.id === 'usr_donna')!
  carl = people.find((p) => p.id === 'usr_carl')!
})

describe('completing a lesson', () => {
  it('records it as the actor’s, at the moment it was given', async () => {
    const before = await everyRow()
    const row = written(await completeLesson(carl, { lessonId: LESSON }, NOW))
    expect(row).toEqual({
      id: row.id,
      orgId: carl.orgId,
      userId: 'usr_carl',
      lessonId: LESSON,
      positionSeconds: 0,
      completedAt: NOW,
      updatedAt: NOW,
    })
    expect(await allBut(row.id)).toEqual(before)
  })

  it('keeps the place in the video, and nobody else’s row changes', async () => {
    const others = await allBut(DONNAS)
    const row = written(await completeLesson(donna, { lessonId: LESSON }, NOW))
    expect(row).toMatchObject({ id: DONNAS, positionSeconds: 1638, completedAt: NOW })
    expect(await allBut(DONNAS)).toEqual(others)
  })
})

describe('reopening a lesson', () => {
  it('takes back the completion, and keeps the place', async () => {
    await completeLesson(carl, { lessonId: LESSON }, NOW)
    await completeLesson(donna, { lessonId: LESSON }, NOW)
    const others = await allBut(DONNAS)
    const row = written(await reopenLesson(donna, { lessonId: LESSON }, LATER))
    expect(row).toMatchObject({
      id: DONNAS,
      positionSeconds: 1638,
      completedAt: null,
      updatedAt: LATER,
    })
    // Carl’s, and every other lesson Donna has finished.
    expect(await allBut(DONNAS)).toEqual(others)
  })

  it('has nothing to take back where nothing is recorded', async () => {
    const before = await everyRow()
    expect(written(await reopenLesson(carl, { lessonId: LESSON }, NOW))).toBeNull()
    expect(await everyRow()).toEqual(before)
  })
})

describe('saving the place in a video', () => {
  const save = (seconds: number, actor = donna, now = NOW) =>
    savePosition(actor, { lessonId: LESSON, seconds }, now)

  it('starts a row, and then moves it', async () => {
    const before = await everyRow()
    const first = written(await save(86_400, carl))
    expect(first).toMatchObject({
      orgId: carl.orgId,
      userId: 'usr_carl',
      positionSeconds: 86_400,
      completedAt: null,
      updatedAt: NOW,
    })
    expect(written(await save(0, carl, LATER))).toEqual({
      ...first,
      positionSeconds: 0,
      updatedAt: LATER,
    })
    expect(await allBut(first.id)).toEqual(before)
  })

  it('leaves a completed lesson complete', async () => {
    await completeLesson(donna, { lessonId: LESSON }, NOW)
    expect(written(await save(611, donna, LATER))).toMatchObject({
      positionSeconds: 611,
      completedAt: NOW,
    })
  })

  it.each([-1, 86_401, 61.5, NaN])('refuses %s seconds, and writes nothing', async (seconds) => {
    const before = await everyRow()
    expect(await save(seconds)).toMatchObject({
      ok: false,
      refusal: { code: 'invalid', message: 'lesson.video.noSuchPlace' },
    })
    expect(await everyRow()).toEqual(before)
  })
})

describe('a lesson the actor cannot open', () => {
  /** Every one answers alike, whatever else is wrong with the input. */
  const isUnknown = async (lessonId = LESSON, now = NOW) => {
    const before = await everyRow()
    const attempts = [
      await completeLesson(carl, { lessonId }, now),
      await reopenLesson(carl, { lessonId }, now),
      await savePosition(carl, { lessonId, seconds: 611 }, now),
      await savePosition(carl, { lessonId, seconds: -1 }, now),
    ]
    for (const attempt of attempts) {
      expect(attempt).toEqual({ ok: false, refusal: { code: 'not_found' } })
    }
    expect(await everyRow()).toEqual(before)
  }

  it('does not exist for them, and neither does one that never did', async () => {
    await isUnknown('lsn_nowhere')
    await isUnknown('lsn_mat201_1_1') // Carl takes one course, not this one.
    await isUnknown('lsn_psy101_8_1') // Waits for the unit before it.
  })

  it('does not exist for its students while its course is a draft', async () => {
    await getDb().update(courses).set({ publishedAt: null }).where(eq(courses.id, 'crs_psy101'))
    await isUnknown()
  })

  it('exists from the moment it opens', async () => {
    await getDb()
      .update(units)
      .set({ releaseKind: 'onDate', releaseAt: NOW, releaseAfterUnitId: null })
      .where(eq(units.id, 'unit_psy101_6'))
    await isUnknown(LESSON, '2026-05-21T23:47:12.999Z')
    expect((await savePosition(carl, { lessonId: LESSON, seconds: 611 }, NOW)).ok).toBe(true)
    expect((await completeLesson(carl, { lessonId: LESSON }, NOW)).ok).toBe(true)
    expect((await reopenLesson(carl, { lessonId: LESSON }, NOW)).ok).toBe(true)
  })
})
