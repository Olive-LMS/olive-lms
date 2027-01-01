// @vitest-environment node
import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { assignments, organizations, submissions } from '@/db/schema'
import type { RichText } from '@/fixtures/types'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { say } from '@/test/messages'
import { saveAssignment, stopCollecting } from './assignment-settings'
import type { Actor, MessageKey, MessageValues, Refusal, Result } from './operation'

vi.mock('@/db/client', () => import('@/test/db'))

const NOW = '2026-05-21T23:47:13.000Z'
const PSY = 'crs_psy101' // Maya teaches it.
const QUIZ = 'gitm_psy101_quiz_1' // Only marked. Due on 27 April.
const FINAL = 'gitm_psy101_final_1' // Handed in, by nobody yet. Due on 15 June.
const PROPOSAL = 'gitm_psy101_assignment_2' // Donna has handed it in twice.

const doc = (text: string): RichText => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})
const linked = (href: string): RichText => {
  const marks = [{ type: 'link', attrs: { href } }]
  const content = [{ type: 'text', text: 'this', marks }]
  return { type: 'doc', content: [{ type: 'paragraph', content }] }
}

type Settings = Parameters<typeof saveAssignment>[1]
let people: Actor[]
const person = (id: string) => people.find((p) => p.id === id)!
const save = (input: Partial<Settings> = {}, actor = person('usr_maya')) =>
  saveAssignment(
    actor,
    {
      courseId: PSY,
      itemId: QUIZ,
      accepts: { text: false, link: true, files: false },
      late: { policy: 'accept', until: null },
      maxAttempts: 3,
      instructions: doc('Do this'),
      ...input,
    },
    NOW,
  )
const stop = (itemId: string, courseId = PSY, actor = person('usr_maya')) =>
  stopCollecting(actor, { courseId, itemId }, NOW)

const everything = async () => [
  ...(await getDb().select().from(assignments).orderBy(assignments.gradeItemId)),
  ...(await getDb().select().from(submissions).orderBy(submissions.id)),
]
const settingsOf = async (id: string) =>
  (await getDb().select().from(assignments).where(eq(assignments.gradeItemId, id)))[0]
const others = async (id: string) => (await everything()).filter((row) => row.gradeItemId !== id)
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

beforeAll(migrateDatabase)
beforeEach(async () => {
  await emptyDatabase()
  await loadDemo(getDb())
  people = await getDb().query.users.findMany()
})

describe('letting students hand in', () => {
  it('starts with what was given', async () => {
    const before = await everything()
    const settings = written(await save())
    expect(settings).toEqual({
      gradeItemId: QUIZ,
      orgId: person('usr_maya').orgId,
      instructions: doc('Do this'),
      acceptsText: false,
      acceptsLink: true,
      acceptsFiles: false,
      latePolicy: 'accept',
      lateUntil: null,
      maxAttempts: 3,
      createdAt: NOW,
    })
    expect(await settingsOf(QUIZ)).toEqual(settings)
    expect(await others(QUIZ)).toEqual(before)
  })

  it('changes every setting, and not when it started', async () => {
    const before = await settingsOf(FINAL)
    const rest = await others(FINAL)
    const settings = written(
      await save({
        itemId: FINAL,
        accepts: { text: false, link: true, files: true },
        // Left over from before the policy was chosen, and not a day.
        late: { policy: 'refuse', until: 'soon' },
        maxAttempts: null,
        instructions: null,
      }),
    )
    expect(settings).toEqual({
      ...before,
      instructions: null,
      acceptsText: false,
      acceptsLink: true,
      latePolicy: 'refuse',
      lateUntil: null,
      maxAttempts: null,
    })
    expect(await settingsOf(FINAL)).toEqual(settings)
    expect(await others(FINAL)).toEqual(rest)
  })

  it('reads instructions as an editor sends them, and keeps none that say nothing', async () => {
    const sent = (instructions: string) => save({ instructions })
    expect(written(await sent(JSON.stringify(doc('Do that')))).instructions).toEqual(doc('Do that'))
    for (const blank of ['', JSON.stringify(doc(' \t'))]) {
      expect(written(await sent(blank)).instructions).toBeNull()
    }
  })

  it('takes late work until the last day for it ends, which is after the due date', async () => {
    const until = (day: string | null) => save({ late: { policy: 'until', until: day } })
    const message = 'teaching.assignment.lateBeforeDue'
    await refuses({ code: 'conflict', message }, () => until('2026-04-27'))
    expect(written(await until('2026-04-28')).lateUntil).toBe('2026-04-28T23:59:00.000Z')
  })

  it('ends that last day where the institution is, and keeps its time until it is changed', async () => {
    await getDb().update(organizations).set({ timeZone: 'Australia/Lord_Howe' })
    const until = async (day: string) =>
      written(await save({ late: { policy: 'until', until: day } })).lateUntil
    expect(await until('2026-04-28')).toBe('2026-04-28T13:29:00.000Z')

    // Half past six in the morning of the twenty-ninth there.
    const early = '2026-04-28T20:00:00.000Z'
    await getDb()
      .update(assignments)
      .set({ lateUntil: early })
      .where(eq(assignments.gradeItemId, QUIZ))
    expect(await until('2026-04-29')).toBe(early)
    expect(await until('2026-04-30')).toBe('2026-04-30T13:29:00.000Z')
  })

  const HOW_MANY = 'teaching.assignment.attempts'
  const LAST_DAY = 'teaching.assignment.lateUntil'
  it.each<[string, Partial<Settings>, MessageKey, MessageValues?]>([
    [
      'nothing to hand in',
      { accepts: { text: false, link: false, files: false } },
      'teaching.assignment.accepts',
    ],
    ['no such policy', { late: { policy: 'perhaps', until: null } }, 'teaching.assignment.late'],
    ['no last day', { late: { policy: 'until', until: null } }, LAST_DAY],
    ['a last day no month has', { late: { policy: 'until', until: '2026-04-31' } }, LAST_DAY],
    ['no attempts', { maxAttempts: 0 }, HOW_MANY],
    ['a hundred attempts', { maxAttempts: 100 }, HOW_MANY, { maximum: 99 }],
    ['part of an attempt', { maxAttempts: 1.5 }, HOW_MANY],
    ['attempts that are no number', { maxAttempts: NaN }, HOW_MANY],
    [
      'instructions nobody would read to the end',
      { instructions: doc('x'.repeat(200_001)) },
      'teaching.assignment.instructions.tooLong',
    ],
    [
      'a link to somewhere else in the instructions',
      { instructions: linked('javascript:alert(1)') },
      'teaching.assignment.instructions.badLink',
    ],
    [
      'instructions cut off on the way',
      { instructions: JSON.stringify(doc('Do this')).slice(0, -3) },
      'teaching.assignment.instructions.unreadable',
    ],
  ])('is refused with %s', (_what, input, message, values) =>
    refuses({ code: 'invalid', message, values }, () => save(input)),
  )
})

describe('going back to only marking', () => {
  it('takes the settings away, and answers with what they were', async () => {
    const before = await settingsOf(FINAL)
    const rest = await others(FINAL)
    expect(written(await stop(FINAL))).toEqual(before)
    expect(await everything()).toEqual(rest)
    expect(written(await stop(FINAL))).toBeNull()
  })

  it('is refused once anyone has handed something in', () =>
    refuses(
      {
        code: 'conflict',
        message: 'teaching.assignment.handedIn',
      },
      () => stop(PROPOSAL),
    ))
})

describe('an item the actor cannot change', () => {
  it('is one of another course they teach', async () => {
    const message = 'teaching.gone'
    for (const itemId of ['gitm_soc101_quiz_1', 'gitm_nowhere']) {
      await refuses({ code: 'not_found', message }, () => save({ itemId }))
      await refuses({ code: 'not_found', message }, () => stop(itemId))
    }
  })

  it('is any in a course they do not teach, whatever else is wrong', async () => {
    const isUnknown = async (actor: Actor, courseId: string, itemId = FINAL) => {
      const where = { courseId, itemId }
      await refuses({ code: 'not_found' }, () => save(where, actor))
      await refuses({ code: 'not_found' }, () => save({ ...where, maxAttempts: 0 }, actor))
      await refuses({ code: 'not_found' }, () => stop(itemId, courseId, actor))
    }
    await isUnknown(person('usr_maya'), 'crs_mat201', 'gitm_mat201_midterm_1')
    await isUnknown(person('usr_donna'), PSY) // Takes it.
    await isUnknown({ ...person('usr_maya'), role: 'learner' }, PSY)
    await isUnknown(person('usr_tomas'), 'crs_nowhere')
    expect((await save({}, person('usr_tomas'))).ok).toBe(true)
  })
})
