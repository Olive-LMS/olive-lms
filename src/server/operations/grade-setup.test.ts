// @vitest-environment node
import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { assignments, gradeCategories, gradeItems, grades, organizations } from '@/db/schema'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { say } from '@/test/messages'
import {
  addCategory,
  addItem,
  deleteCategory,
  deleteItem,
  updateCategory,
  updateItem,
} from './grade-setup'
import type { Actor, MessageKey, MessageValues, Refusal, Result } from './operation'

vi.mock('@/db/client', () => import('@/test/db'))

const NOW = '2026-05-21T23:47:13.000Z'
const PSY = 'crs_psy101' // Maya teaches it.
const QUIZZES = 'gcat_psy101_quizzes'
const EXAMS = 'gcat_psy101_final'
const QUIZ = 'gitm_psy101_quiz_1' // Out of 20. Donna has 18 and Carl has 14.
const FINAL = 'gitm_psy101_final_1' // Nobody has a mark, or has handed anything in.
const PROPOSAL = 'gitm_psy101_assignment_2' // Donna has handed it in twice.
const SOC_ITEM = 'gitm_soc101_quiz_1' // Maya teaches this course too.
const SOC_CATEGORY = 'gcat_soc101_quizzes'

const LABS = { courseId: PSY, name: 'Labs', weight: 12.5 }
const ESSAY = {
  courseId: PSY,
  name: 'Essay',
  categoryId: EXAMS,
  pointsPossible: 37.5,
  due: '2026-02-28',
}

let people: Actor[]
const person = (id: string) => people.find((p) => p.id === id)!
const maya = () => person('usr_maya')
const everything = async () => [
  await getDb().select().from(gradeCategories).orderBy(gradeCategories.id),
  await getDb().select().from(gradeItems).orderBy(gradeItems.id),
  await getDb().select().from(assignments).orderBy(assignments.gradeItemId),
]
/** Everything but one row. */
const allBut = async (id: string) =>
  (await everything()).map((rows) => rows.filter((row) => !('id' in row) || row.id !== id))
const rowOf = async (id: string) =>
  (await everything()).flat().find((row) => 'id' in row && row.id === id)
const written = <T>(result: Result<T>): T => {
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.refusal)}`)
  return result.value
}
const refuses = async (refusal: Refusal, attempt: () => Promise<Result<unknown>>) => {
  const before = await everything()
  expect(await attempt()).toEqual({ ok: false, refusal })
  expect(await everything()).toEqual(before)
  // Throws when the sentence has a gap the refusal does not fill.
  if (refusal.message) say(refusal.message, refusal.values)
}
const NOT_HERE: Refusal = {
  code: 'not_found',
  message: 'teaching.gone',
}

beforeAll(migrateDatabase)
beforeEach(async () => {
  await emptyDatabase()
  await loadDemo(getDb())
  people = await getDb().query.users.findMany()
})

describe('a category', () => {
  it('is added to the course', async () => {
    const before = await everything()
    const category = written(await addCategory(maya(), { ...LABS, name: ' Labs ' }, NOW))
    expect(category).toEqual({ id: category.id, orgId: maya().orgId, ...LABS, createdAt: NOW })
    expect(await rowOf(category.id)).toEqual(category)
    expect(await allBut(category.id)).toEqual(before)
  })

  it('is changed without touching another', async () => {
    const others = await allBut(QUIZZES)
    const before = await rowOf(QUIZZES)
    const category = written(
      await updateCategory(maya(), { ...LABS, categoryId: QUIZZES, weight: 0 }, NOW),
    )
    expect(category).toEqual({ ...before, name: 'Labs', weight: 0 })
    expect(await rowOf(QUIZZES)).toEqual(category)
    expect(await allBut(QUIZZES)).toEqual(others)
  })

  it('can be the whole of the grade', async () => {
    expect(written(await addCategory(maya(), { ...LABS, weight: 100 }, NOW)).weight).toBe(100)
  })

  it.each<[string, Partial<typeof LABS>, MessageKey, MessageValues?]>([
    ['no name', { name: '  ' }, 'teaching.gradeSetup.category.name'],
    [
      'too long a name',
      { name: 'x'.repeat(201) },
      'teaching.gradeSetup.nameTooLong',
      { maximum: 200 },
    ],
    ['no weight', { weight: NaN }, 'teaching.gradeSetup.category.weight'],
    ['a weight below nothing', { weight: -0.5 }, 'teaching.gradeSetup.category.weight'],
    [
      'more than all of it',
      { weight: 100.5 },
      'teaching.gradeSetup.category.weightTooHigh',
      { maximum: 100 },
    ],
  ])('is refused with %s', async (_what, input, message, values) => {
    const given = { ...LABS, ...input }
    await refuses({ code: 'invalid', message, values }, () => addCategory(maya(), given, NOW))
    await refuses({ code: 'invalid', message, values }, () =>
      updateCategory(maya(), { ...given, categoryId: QUIZZES }, NOW),
    )
  })

  it('is deleted once nothing is in it, and not before', async () => {
    const drop = () => deleteCategory(maya(), { courseId: PSY, categoryId: EXAMS }, NOW)
    const message = 'teaching.gradeSetup.category.inUse'
    await refuses({ code: 'conflict', message }, drop)
    await getDb().update(gradeItems).set({ categoryId: QUIZZES }).where(eq(gradeItems.id, FINAL))
    const others = await allBut(EXAMS)
    expect(written(await drop())).toMatchObject({ id: EXAMS, name: 'Final Exam' })
    expect(await everything()).toEqual(others)
    await refuses(NOT_HERE, drop)
  })
})

describe('an item', () => {
  it('is added to the course, and taken until the day it is due ends', async () => {
    const before = await everything()
    const item = written(await addItem(maya(), { ...ESSAY, name: ' Essay' }, NOW))
    const { due: _due, ...facts } = ESSAY
    expect(item).toEqual({
      id: item.id,
      orgId: maya().orgId,
      ...facts,
      dueAt: '2026-02-28T23:59:00.000Z',
      createdAt: NOW,
    })
    expect(await rowOf(item.id)).toEqual(item)
    expect(await allBut(item.id)).toEqual(before)
  })

  it('is changed without touching another, and keeps its time on the same day', async () => {
    const early = '2026-04-27T09:30:00.000Z'
    await getDb().update(gradeItems).set({ dueAt: early }).where(eq(gradeItems.id, QUIZ))
    const others = await allBut(QUIZ)
    const before = await rowOf(QUIZ)
    const change = (due: string) => updateItem(maya(), { ...ESSAY, itemId: QUIZ, due }, NOW)
    const changed = { ...before, name: 'Essay', categoryId: EXAMS, pointsPossible: 37.5 }
    expect(written(await change('2026-04-27'))).toEqual({ ...changed, dueAt: early })
    const moved = { ...changed, dueAt: '2026-04-26T23:59:00.000Z' }
    expect(written(await change('2026-04-26'))).toEqual(moved)
    expect(await rowOf(QUIZ)).toEqual(moved)
    expect(await allBut(QUIZ)).toEqual(others)
  })

  it('is due as its day ends where the institution is', async () => {
    await getDb().update(organizations).set({ timeZone: 'Australia/Lord_Howe' })
    // Eleven hours ahead, until the clocks go back half an hour early on the fifth.
    const added = written(await addItem(maya(), { ...ESSAY, due: '2026-04-04' }, NOW))
    expect(added.dueAt).toBe('2026-04-04T12:59:00.000Z')
    const change = (due: string) => updateItem(maya(), { ...ESSAY, itemId: QUIZ, due }, NOW)
    expect(written(await change('2026-04-05')).dueAt).toBe('2026-04-05T13:29:00.000Z')

    // A quarter to seven in the morning of the fifth there.
    const early = '2026-04-04T20:15:00.000Z'
    await getDb().update(gradeItems).set({ dueAt: early }).where(eq(gradeItems.id, QUIZ))
    expect(written(await change('2026-04-05')).dueAt).toBe(early)
    expect(written(await change('2026-04-04')).dueAt).toBe('2026-04-04T12:59:00.000Z')
  })

  it.each<[string, Partial<typeof ESSAY>, Refusal]>([
    ['no name', { name: ' ' }, { code: 'invalid', message: 'teaching.gradeSetup.item.name' }],
    [
      'no points',
      { pointsPossible: NaN },
      { code: 'invalid', message: 'teaching.gradeSetup.item.points' },
    ],
    [
      'points below nothing',
      { pointsPossible: -1 },
      { code: 'invalid', message: 'teaching.gradeSetup.item.points' },
    ],
    [
      'nothing to gain',
      { pointsPossible: 0 },
      { code: 'invalid', message: 'teaching.gradeSetup.item.noPoints' },
    ],
    [
      'a day its month does not have',
      { due: '2026-02-29' },
      { code: 'invalid', message: 'teaching.gradeSetup.item.due' },
    ],
    [
      'a category of another course',
      { categoryId: SOC_CATEGORY },
      { code: 'not_found', message: 'teaching.gradeSetup.item.category' },
    ],
  ])('is refused with %s', async (_what, input, refusal) => {
    const given = { ...ESSAY, ...input }
    await refuses(refusal, () => addItem(maya(), given, NOW))
    await refuses(refusal, () => updateItem(maya(), { ...given, itemId: QUIZ }, NOW))
  })

  it('cannot be worth less than a mark somebody has', async () => {
    const worth = (pointsPossible: number) =>
      updateItem(maya(), { ...ESSAY, itemId: QUIZ, pointsPossible }, NOW)
    const message = 'teaching.gradeSetup.item.higherMark'
    await refuses({ code: 'conflict', message }, () => worth(17.5))
    expect(written(await worth(18)).pointsPossible).toBe(18)
  })

  it('is deleted only while it has no marks and no work', async () => {
    const drop = (itemId: string) => deleteItem(maya(), { courseId: PSY, itemId }, NOW)
    const marked = 'teaching.gradeSetup.item.marked'
    await refuses({ code: 'conflict', message: marked }, () => drop(PROPOSAL))
    await getDb().delete(grades).where(eq(grades.gradeItemId, PROPOSAL))
    const handedIn = 'teaching.gradeSetup.item.handedIn'
    await refuses({ code: 'conflict', message: handedIn }, () => drop(PROPOSAL))

    const before = await rowOf(FINAL)
    const [categories, items, settings] = await everything()
    expect(written(await drop(FINAL))).toEqual(before)
    expect(await everything()).toEqual([
      categories,
      items!.filter((row) => row !== undefined && 'id' in row && row.id !== FINAL),
      settings!.filter((row) => !('gradeItemId' in row) || row.gradeItemId !== FINAL),
    ])
    await refuses(NOT_HERE, () => drop(FINAL))
  })
})

describe('what the actor cannot change', () => {
  const attempts = (actor: Actor, courseId: string, itemId: string, categoryId: string) => [
    () => updateCategory(actor, { ...LABS, courseId, categoryId }, NOW),
    () => deleteCategory(actor, { courseId, categoryId }, NOW),
    () => updateItem(actor, { ...ESSAY, courseId, itemId }, NOW),
    () => deleteItem(actor, { courseId, itemId }, NOW),
  ]

  it('is a row of another course they teach', async () => {
    for (const attempt of attempts(maya(), PSY, SOC_ITEM, SOC_CATEGORY)) {
      await refuses(NOT_HERE, attempt)
    }
  })

  it('is anything in a course they do not teach, whatever else is wrong', async () => {
    const isUnknown = async (actor: Actor, courseId: string, item = QUIZ, category = QUIZZES) => {
      for (const attempt of [
        ...attempts(actor, courseId, item, category),
        () => addCategory(actor, { ...LABS, courseId }, NOW),
        () => addCategory(actor, { ...LABS, courseId, name: '' }, NOW),
        () => addItem(actor, { ...ESSAY, courseId }, NOW),
        () => addItem(actor, { ...ESSAY, courseId, due: '' }, NOW),
      ]) {
        await refuses({ code: 'not_found' }, attempt)
      }
    }
    await isUnknown(maya(), 'crs_mat201', 'gitm_mat201_midterm_1', 'gcat_mat201_midterm')
    await isUnknown(person('usr_donna'), PSY) // Takes it.
    await isUnknown({ ...maya(), role: 'learner' }, PSY)
    await isUnknown(person('usr_tomas'), 'crs_nowhere')
    expect((await addCategory(person('usr_tomas'), LABS, NOW)).ok).toBe(true)
  })
})
