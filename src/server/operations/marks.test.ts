// @vitest-environment node
import { and, eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { enrollments, grades, users } from '@/db/schema'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { say } from '@/test/messages'
import { saveMarks, type Mark, type MarkChange } from './marks'
import type { Actor, MessageKey, MessageValues, Refusal, Result } from './operation'

vi.mock('@/db/client', () => import('@/test/db'))

const NOW = '2026-05-21T23:47:13.000Z'
const LATER = '2026-05-22T00:03:41.000Z'
const PSY = 'crs_psy101' // Maya teaches it. Donna and Carl take it.
const QUIZ = 'gitm_psy101_quiz_1' // Out of 20. Donna has 18 and Carl has 14.
const FINAL = 'gitm_psy101_final_1' // Out of 100. Nobody has a mark.
const DONNAS = { points: 18, feedback: 'Missed one question on operational definitions.' }
const CARLS = { points: 14, feedback: 'Review the section on operational definitions.' }
const NOTHING = { points: null, feedback: '' }

type Given = Parameters<typeof saveMarks>[1]['marks']
let people: Actor[]
const person = (id: string) => people.find((p) => p.id === id)!
const save = (marks: Given, { itemId = QUIZ, courseId = PSY, as = 'usr_maya', now = NOW } = {}) =>
  saveMarks(person(as), { courseId, itemId, marks }, now)

const everyMark = () => getDb().select().from(grades).orderBy(grades.id)
const markOf = async (userId: string, itemId = QUIZ) =>
  (await everyMark()).find((m) => m.userId === userId && m.gradeItemId === itemId)
const others = async (...ids: string[]) => (await everyMark()).filter((m) => !ids.includes(m.id))
const written = (result: Result<MarkChange[]>): MarkChange[] => {
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.refusal)}`)
  return result.value
}
const refuses = async (refusal: Refusal, ...given: Parameters<typeof save>) => {
  const before = await everyMark()
  expect(await save(...given)).toEqual({ ok: false, refusal })
  expect(await everyMark()).toEqual(before)
  // Throws when the sentence has a gap the refusal does not fill.
  if (refusal.message) say(refusal.message, refusal.values)
}

beforeAll(migrateDatabase)
beforeEach(async () => {
  await emptyDatabase()
  await loadDemo(getDb())
  people = await getDb().query.users.findMany()
})

describe('saving marks', () => {
  it('gives one, and answers with it', async () => {
    const before = await everyMark()
    const changes = written(
      await save(
        { usr_carl: { points: 71.5, feedback: ' Good\n', was: NOTHING } },
        { itemId: FINAL },
      ),
    )
    const after: Mark = {
      id: changes[0]!.after!.id,
      orgId: person('usr_maya').orgId,
      userId: 'usr_carl',
      gradeItemId: FINAL,
      points: 71.5,
      feedback: 'Good',
      gradedAt: NOW,
    }
    expect(changes).toEqual([{ userId: 'usr_carl', before: null, after }])
    expect(await others(after.id)).toEqual(before)
    expect(await markOf('usr_carl', FINAL)).toEqual(after)
  })

  it('changes one and takes one away, and says what each was', async () => {
    const [donna, carl] = [await markOf('usr_donna'), await markOf('usr_carl')]
    const rest = await others(donna!.id, carl!.id)
    const changes = written(
      await save({
        // Donna has marks for other items, and keeps them.
        usr_donna: { ...NOTHING, was: DONNAS },
        usr_carl: { points: 0, feedback: CARLS.feedback, was: CARLS },
      }),
    )
    const after = { ...carl, points: 0, gradedAt: NOW }
    expect(changes).toHaveLength(2)
    expect(changes).toEqual(
      expect.arrayContaining([
        { userId: 'usr_donna', before: donna, after: null },
        { userId: 'usr_carl', before: carl, after },
      ]),
    )
    expect(await everyMark()).toHaveLength(rest.length + 1)
    expect(await everyMark()).toEqual(expect.arrayContaining([...rest, after]))
  })

  it('leaves alone a mark that is the same, or that it was told nothing about', async () => {
    const carl = await markOf('usr_carl')
    const changes = written(
      await save({ usr_donna: { ...DONNAS, feedback: 'Better', was: DONNAS } }, { now: LATER }),
    )
    expect(changes.map((change) => change.userId)).toEqual(['usr_donna'])
    expect(await markOf('usr_carl')).toEqual(carl)

    const message = 'teaching.marks.unchanged'
    await refuses({ code: 'conflict', message }, { usr_carl: { ...CARLS, was: CARLS } })
    await refuses({ code: 'conflict', message }, {})
  })

  const wrong = (message: MessageKey, values: MessageValues = {}): Refusal => ({
    code: 'invalid',
    message,
    values: { name: 'Carl Winkel', ...values },
  })
  const outOfRange = wrong('teaching.marks.outOfRange', { possible: 20 })

  it('takes the most an item is worth, and no more', async () => {
    const give = (points: number) => ({ usr_carl: { ...CARLS, points, was: CARLS } })
    for (const points of [20.5, -0.5, NaN, Infinity]) {
      await refuses(outOfRange, give(points))
    }
    expect(written(await save(give(20)))[0]!.after!.points).toBe(20)
  })

  it('saves nobody’s when one is wrong', async () => {
    const good = { usr_donna: { points: 19, feedback: '', was: DONNAS } }
    const sheets: [Given[string], Refusal][] = [
      [{ ...CARLS, points: 21, was: CARLS }, outOfRange],
      [{ points: null, feedback: 'See me', was: CARLS }, wrong('teaching.marks.feedbackAlone')],
      [
        { points: 14, feedback: 'x'.repeat(2001), was: CARLS },
        wrong('teaching.marks.feedbackTooLong'),
      ],
    ]
    for (const [usr_carl, refusal] of sheets) {
      await refuses(refusal, { ...good, usr_carl })
      await refuses(refusal, { usr_carl, ...good })
    }
  })

  it('will not undo what somebody else has saved since', async () => {
    await save({ usr_carl: { ...CARLS, points: 15, was: CARLS } })
    const conflict: Refusal = {
      code: 'conflict',
      message: 'teaching.marks.changed',
      values: { name: 'Carl Winkel' },
    }
    await refuses(conflict, { usr_carl: { ...CARLS, points: 12, was: CARLS } })
    // The same mark, with feedback somebody has since rewritten.
    const reworded = { points: 15, feedback: 'Reworded' }
    await refuses(conflict, { usr_carl: { ...reworded, points: 12, was: reworded } })
    await refuses(conflict, { usr_carl: { ...CARLS, was: NOTHING } })
    // Not meaning to change Carl’s does not get in the way of Donna’s.
    const changes = written(
      await save({
        usr_carl: { ...CARLS, was: CARLS },
        usr_donna: { points: 17, feedback: '', was: DONNAS },
      }),
    )
    expect(changes.map((change) => change.userId)).toEqual(['usr_donna'])
    expect((await markOf('usr_carl'))!.points).toBe(15)
  })

  it('passes over anyone who is not a student in the course', async () => {
    const carl = and(eq(enrollments.userId, 'usr_carl'), eq(enrollments.courseId, PSY))
    await getDb().update(enrollments).set({ role: 'ta' }).where(carl)
    const given = { points: 999, feedback: '', was: NOTHING }
    await refuses(
      { code: 'conflict', message: 'teaching.marks.unchanged' },
      { usr_carl: given, usr_anisha: given, usr_maya: given, usr_nobody: given },
    )
  })
})

describe('an item the actor cannot mark', () => {
  const marks = { usr_donna: { points: 1, feedback: '', was: DONNAS } }

  it('is one of another course, or none', async () => {
    const message = 'teaching.gone'
    // Maya teaches the course it is in, and named a different one.
    await refuses({ code: 'not_found', message }, marks, { courseId: 'crs_soc101' })
    await refuses({ code: 'not_found', message }, marks, { itemId: 'gitm_nowhere' })
  })

  it('is in no course at all when they do not teach it', async () => {
    const MAT = { courseId: 'crs_mat201', itemId: 'gitm_mat201_midterm_1' }
    for (const given of [marks, { usr_donna: 'nonsense' } as unknown as Given]) {
      await refuses({ code: 'not_found' }, given, MAT)
      await refuses({ code: 'not_found' }, given, { as: 'usr_donna' })
      await refuses({ code: 'not_found' }, given, { courseId: 'crs_nowhere', as: 'usr_tomas' })
    }
    await getDb().update(users).set({ role: 'learner' }).where(eq(users.id, 'usr_maya'))
    people = await getDb().query.users.findMany()
    await refuses({ code: 'not_found' }, marks)
    expect((await save(marks, { as: 'usr_tomas' })).ok).toBe(true)
  })
})
