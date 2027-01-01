// @vitest-environment node
import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { lessonBlocks, lessonProgress, lessons, notes } from '@/db/schema'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { addLesson, deleteLesson, moveLesson, updateLesson, type LessonDetails } from './lessons'
import type { Actor, MessageKey, MessageValues, Refusal, Result } from './operation'
import type { Lesson } from './outline'

vi.mock('@/db/client', () => import('@/test/db'))

const NOW = '2026-05-21T23:47:13.000Z'
const PSY = 'crs_psy101'
const MAT = 'crs_mat201' // Maya does not teach this one.
const UNIT = 'unit_psy101_7' // Three lessons nobody has started.
const FIRST = 'lsn_psy101_7_1'
const WORKED = 'lsn_psy101_6_2' // Has progress and notes.
const THEIRS = 'lsn_mat201_1_1'

const DETAILS: LessonDetails = {
  title: 'Dreams',
  subtitle: 'Freud and after',
  kind: 'practice',
  durationSeconds: 754,
  required: false,
}

let maya: Actor
let carl: Actor // A student in PSY.

const add = (details: Partial<LessonDetails> = {}, where = {}, actor = maya) =>
  addLesson(
    actor,
    { courseId: PSY, unitId: UNIT, details: { ...DETAILS, ...details }, ...where },
    NOW,
  )
const change = (details: Partial<LessonDetails> = {}, where = {}, actor = maya) =>
  updateLesson(
    actor,
    { courseId: PSY, lessonId: WORKED, details: { ...DETAILS, ...details }, ...where },
    NOW,
  )
const move = (input: Partial<Parameters<typeof moveLesson>[1]> = {}, actor = maya) =>
  moveLesson(actor, { courseId: PSY, lessonId: FIRST, direction: 'down', ...input }, NOW)
const drop = (input: Partial<Parameters<typeof deleteLesson>[1]> = {}, actor = maya) =>
  deleteLesson(actor, { courseId: PSY, lessonId: FIRST, ...input }, NOW)

const everyLesson = () => getDb().select().from(lessons).orderBy(lessons.id)
const byId = async () =>
  new Map((await everyLesson()).map((lesson): [string, Lesson] => [lesson.id, lesson]))
/** The last number of each of the unit's lessons in order, and where each is. */
const order = async () =>
  (
    await getDb().select().from(lessons).where(eq(lessons.unitId, UNIT)).orderBy(lessons.ordinal)
  ).map((l) => `${l.ordinal}:${l.id.replace('lsn_psy101_7_', '')}`)
const written = <T>(result: Result<T>): T => {
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.refusal)}`)
  return result.value
}
const refuses = async (refusal: Refusal, attempt: () => Promise<Result<unknown>>) => {
  const before = await everyLesson()
  expect(await attempt()).toEqual({ ok: false, refusal })
  expect(await everyLesson()).toEqual(before)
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
  // Out of step with how many there are, as an import can leave them.
  await getDb().update(lessons).set({ ordinal: 9 }).where(eq(lessons.id, 'lsn_psy101_7_3'))
})

describe('adding a lesson', () => {
  it('puts it last in its unit, and changes no other', async () => {
    const before = await byId()
    const lesson = written(await add({ title: ' Dreams ', subtitle: '\tFreud and after ' }))
    expect(lesson).toEqual({
      ...DETAILS,
      id: lesson.id,
      orgId: maya.orgId,
      unitId: UNIT,
      ordinal: 10,
      createdAt: NOW,
    })
    expect(await byId()).toEqual(before.set(lesson.id, lesson))
  })

  it('is refused in a unit that is not in the course', async () => {
    for (const unitId of ['unit_mat201_1', 'unit_nowhere']) {
      await refuses(GONE, () => add({}, { unitId }))
    }
  })
})

describe('changing a lesson', () => {
  it('changes its details, and nothing else about it', async () => {
    const before = await byId()
    const lesson = written(await change())
    expect(lesson).toEqual({ ...before.get(WORKED), ...DETAILS })
    expect(await byId()).toEqual(before.set(lesson.id, lesson))
  })
})

describe('a lesson’s details', () => {
  const LENGTH = 'outline.lesson.length'
  it.each<[string, Partial<LessonDetails>, MessageKey, MessageValues?]>([
    ['a title of nothing but space', { title: ' \n' }, 'outline.lesson.titleBlank'],
    [
      'a title that is too long',
      { title: 'x'.repeat(201) },
      'outline.lesson.titleTooLong',
      { maximum: 200 },
    ],
    [
      'a subtitle that is too long',
      { subtitle: 'x'.repeat(201) },
      'outline.lesson.subtitleTooLong',
      { maximum: 200 },
    ],
    ['a kind there is not', { kind: 'lecture' as 'video' }, 'outline.lesson.kind'],
    ['a length that is no number', { durationSeconds: NaN }, LENGTH],
    ['part of a second', { durationSeconds: 61.5 }, LENGTH],
    ['less than no time', { durationSeconds: -1 }, LENGTH],
    [
      'more than a day',
      { durationSeconds: 86_401 },
      'outline.lesson.lengthTooLong',
      { maximum: 86_400 },
    ],
  ])('are refused: %s', async (_what, details, message, values) => {
    await refuses({ code: 'invalid', message, values }, () => add(details))
    await refuses({ code: 'invalid', message, values }, () => change(details))
  })

  it('can have no subtitle and no length', async () => {
    const details = { subtitle: ' ', durationSeconds: 0 }
    expect(written(await change(details))).toMatchObject({ subtitle: '', durationSeconds: 0 })
  })
})

describe('moving a lesson', () => {
  it('trades places with the one beside it in its unit, and closes any gap', async () => {
    const elsewhere = [...(await byId()).values()].filter((l) => l.unitId !== UNIT)
    const lesson = written(await move())
    expect(await order()).toEqual(['1:2', '2:1', '3:3'])
    expect(lesson).toEqual((await byId()).get(FIRST))
    expect(written(await move({ lessonId: 'lsn_psy101_7_3', direction: 'up' })).ordinal).toBe(2)
    expect(await order()).toEqual(['1:2', '2:3', '3:1'])
    expect((await everyLesson()).filter((l) => l.unitId !== UNIT)).toEqual(elsewhere)
  })

  it('stops at either end of its unit', async () => {
    const STUCK = { code: 'conflict', message: 'outline.lesson.atTheEnd' } as const
    await refuses(STUCK, () => move({ direction: 'up' }))
    await refuses(STUCK, () => move({ lessonId: 'lsn_psy101_7_3' }))
  })

  it('refuses a direction there is not', () =>
    refuses({ code: 'invalid', message: 'outline.whichWay' }, () =>
      move({ direction: 'sideways' as 'up' }),
    ))
})

describe('deleting a lesson', () => {
  const STAYS: Refusal = {
    code: 'conflict',
    message: 'outline.lesson.workedOn',
  }

  it('closes the gap it leaves, and answers with what it was', async () => {
    const before = await byId()
    expect(written(await drop())).toEqual(before.get(FIRST))
    expect(await order()).toEqual(['1:2', '2:3'])
    expect(await getDb().$count(lessons)).toBe(before.size - 1)
    await refuses(GONE, drop)
  })

  it('is refused once a student has progress or a note in it', async () => {
    await getDb().delete(notes)
    await refuses(STAYS, () => drop({ lessonId: WORKED }))
    await getDb().delete(lessonProgress)
    await getDb().insert(notes).values({
      orgId: maya.orgId,
      userId: 'usr_carl',
      lessonId: WORKED,
      body: 'Mine',
      createdAt: NOW,
    })
    await refuses(STAYS, () => drop({ lessonId: WORKED }))
    await getDb().delete(notes)
    // Material is the teacher's own, and goes with the lesson.
    expect(await getDb().$count(lessonBlocks, eq(lessonBlocks.lessonId, WORKED))).toBe(2)
    written(await drop({ lessonId: WORKED }))
    expect(await getDb().$count(lessonBlocks, eq(lessonBlocks.lessonId, WORKED))).toBe(0)
  })
})

describe('a lesson the actor may not change', () => {
  it('is not found through a course they teach', async () => {
    for (const lessonId of [THEIRS, 'lsn_nowhere']) {
      await refuses(GONE, () => change({}, { lessonId }))
      await refuses(GONE, () => move({ lessonId }))
      await refuses(GONE, () => drop({ lessonId }))
    }
  })

  it('does not exist in a course they do not teach, whatever else is wrong', async () => {
    const isUnknown = async (courseId: string, lessonId: string, unitId: string, actor: Actor) => {
      for (const title of ['Dreams', '']) {
        await refuses({ code: 'not_found' }, () => add({ title }, { courseId, unitId }, actor))
        await refuses({ code: 'not_found' }, () => change({ title }, { courseId, lessonId }, actor))
      }
      await refuses({ code: 'not_found' }, () => move({ courseId, lessonId }, actor))
      await refuses({ code: 'not_found' }, () => drop({ courseId, lessonId }, actor))
    }
    await isUnknown(MAT, THEIRS, 'unit_mat201_1', maya)
    await isUnknown('crs_nowhere', THEIRS, 'unit_mat201_1', maya)
    await isUnknown(PSY, FIRST, UNIT, carl)
  })
})
