// @vitest-environment node
import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { courses, files, submissionFiles, submissions } from '@/db/schema'
import type { RichText } from '@/fixtures/types'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { handIn, type Submission } from './hand-in'
import type { Actor, MessageKey, MessageValues, Refusal, Result } from './operation'

vi.mock('@/db/client', () => import('@/test/db'))

const NOW = '2026-05-20T10:07:31.000Z'
const PSY = 'crs_psy101'
const FINAL = 'gitm_psy101_final_1' // Text or files, twice, until two days after it is due.
const PROPOSAL = 'gitm_psy101_assignment_2' // Anything, any number of times. Donna has made two.
const SOC = 'gitm_soc101_assignment_1' // A link or files, once, and nothing late.

const doc = (text: string): RichText => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})

type Work = Parameters<typeof handIn>[1]
let people: Actor[]
const person = (id: string) => people.find((p) => p.id === id)!
const give = (work: Partial<Work> = {}, { as = 'usr_donna', now = NOW } = {}) =>
  handIn(
    person(as),
    { itemId: FINAL, attempt: 1, body: doc('My essay'), link: null, fileIds: [], ...work },
    now,
  )
const upload = async (as = 'usr_donna', courseId = PSY) => {
  const facts = { name: 'essay.pdf', contentType: 'application/pdf', size: 5 }
  const [file] = await getDb()
    .insert(files)
    .values({ orgId: person(as).orgId, uploadedBy: as, courseId, ...facts })
    .returning()
  return file!.id
}
const everything = async () => [
  await getDb().select().from(submissions).orderBy(submissions.id),
  await getDb().select().from(submissionFiles).orderBy(submissionFiles.fileId),
]
const written = (result: Result<Submission>): Submission => {
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.refusal)}`)
  return result.value
}
const refuses = async (refusal: Refusal, ...given: Parameters<typeof give>) => {
  const before = await everything()
  expect(await give(...given)).toEqual({ ok: false, refusal })
  expect(await everything()).toEqual(before)
}

beforeAll(migrateDatabase)
beforeEach(async () => {
  await emptyDatabase()
  await loadDemo(getDb())
  people = await getDb().query.users.findMany()
})

describe('handing work in', () => {
  it('keeps everything given as one attempt of the actor’s, at the moment it was given', async () => {
    const [before] = await everything()
    const [first, second] = [await upload(), await upload()]
    const work = written(
      await give({
        itemId: PROPOSAL,
        attempt: 3,
        link: '  https://example.com/a ',
        fileIds: [first, second, first],
      }),
    )
    expect(work).toEqual({
      id: work.id,
      orgId: person('usr_donna').orgId,
      gradeItemId: PROPOSAL,
      userId: 'usr_donna',
      attempt: 3,
      body: doc('My essay'),
      link: 'https://example.com/a',
      submittedAt: NOW,
    })
    const [after, attached] = await everything()
    expect(after).toHaveLength(before!.length + 1)
    expect(after).toEqual(expect.arrayContaining([...before!, work]))
    expect(attached).toEqual(
      [first, second]
        .sort()
        .map((fileId) => ({ fileId, orgId: work.orgId, submissionId: work.id })),
    )
  })

  it('leaves out a kind of work the assignment does not take', async () => {
    // Not a link at all, which would be refused where one is asked for.
    expect(written(await give({ link: 'my essay' })).link).toBeNull()
    const inTime = { now: '2026-04-24T12:00:00.000Z' }
    const linked = { itemId: SOC, link: 'https://example.com/a' }
    expect(written(await give(linked, inTime)).body).toBeNull()
  })

  it('counts only the actor’s own attempts', async () => {
    await refuses(
      { code: 'conflict', message: 'assignment.handIn.already' },
      { itemId: PROPOSAL, attempt: 1 },
    )
    expect(written(await give({ itemId: PROPOSAL }, { as: 'usr_carl' })).attempt).toBe(1)
  })
})

describe('work that is wrong in itself', () => {
  it.each<[string, Partial<Work>, MessageKey, MessageValues?]>([
    ['nothing', { body: null }, 'assignment.handIn.nothing'],
    [
      'only what is not asked for',
      { body: null, link: 'https://example.com' },
      'assignment.handIn.nothing',
    ],
    ['half a link', { itemId: PROPOSAL, link: 'example.com/a' }, 'assignment.handIn.badLink'],
    ['an answer of nothing but space', { body: doc(' \n ') }, 'assignment.handIn.nothing'],
    [
      'an answer that is not text, beside a link',
      {
        itemId: PROPOSAL,
        link: 'https://example.com',
        body: { type: 'script' } as unknown as RichText,
      },
      'assignment.handIn.answerUnreadable',
    ],
    ['an answer left undefined', { body: undefined }, 'assignment.handIn.answerUnreadable'],
    [
      'too many files',
      { fileIds: Array.from({ length: 21 }, (_, i) => `file_${i}`) },
      'assignment.handIn.tooManyFiles',
      { maximum: 20 },
    ],
    ['attempt zero', { attempt: 0 }, 'assignment.handIn.whichAttempt'],
    ['part of an attempt', { attempt: 1.5 }, 'assignment.handIn.whichAttempt'],
    ['no number of attempts', { attempt: NaN }, 'assignment.handIn.whichAttempt'],
  ])('is refused: %s', (_what, work, message, values) =>
    refuses({ code: 'invalid', message, values }, work),
  )
})

describe('an answer with no words', () => {
  it('is left out, and what is beside it handed in', async () => {
    const work = written(
      await give({ itemId: PROPOSAL, attempt: 3, body: doc(' '), link: 'https://example.com/a' }),
    )
    expect(work.body).toBeNull()
  })
})

describe('work that cannot be taken now', () => {
  const conflict = (message: MessageKey): Refusal => ({ code: 'conflict', message })
  const CLOSED = conflict('assignment.closed.time')

  it('is refused once the attempts run out', async () => {
    await give()
    await refuses(conflict('assignment.handIn.already'), {})
    expect(written(await give({ attempt: 2 })).attempt).toBe(2)
    await refuses(conflict('assignment.closed.attempts'), { attempt: 3 })
  })

  it('is refused from the minute after the last one it is taken in', async () => {
    await refuses(CLOSED, {}, { now: '2026-06-18T00:00:00.000Z' })
    expect((await give({}, { now: '2026-06-17T23:59:59.999Z' })).ok).toBe(true)
  })

  it('is refused from someone teaching the course', () =>
    refuses(conflict('assignment.handIn.studentsOnly'), {}, { as: 'usr_maya' }))

  it('is refused with a file that is not the actor’s own, here, and unused', async () => {
    const mine = await upload()
    const used = await upload()
    await give({ fileIds: [used] })
    const others = [await upload('usr_carl'), await upload('usr_donna', 'crs_soc101'), used]
    for (const other of [...others, 'file_none']) {
      await refuses(
        {
          code: 'not_found',
          message: 'assignment.handIn.uploadGone',
        },
        { attempt: 2, fileIds: [mine, other] },
      )
    }
    expect((await give({ attempt: 2, fileIds: [mine] })).ok).toBe(true)
  })
})

describe('an assignment the actor cannot open', () => {
  /** Every one answers alike, whatever else is wrong with the input. */
  const isUnknown = async (itemId = FINAL, as = 'usr_donna') => {
    for (const body of [doc('My essay'), null]) {
      await refuses({ code: 'not_found' }, { itemId, body }, { as })
    }
  }

  it('does not exist for them, and neither does one that never did', async () => {
    await isUnknown('gitm_nowhere')
    await isUnknown('gitm_psy101_quiz_1') // Marked, with nothing to hand in.
    await isUnknown(SOC, 'usr_carl') // Carl takes one course, not this one.
  })

  it('does not exist for its students while its course is a draft', async () => {
    await getDb().update(courses).set({ publishedAt: null }).where(eq(courses.id, PSY))
    await isUnknown()
  })
})
