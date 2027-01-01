// @vitest-environment node
import { and, eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { enrollments, users } from '@/db/schema'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { say } from '@/test/messages'
import type { Actor, Refusal, Result } from './operation'
import { enrollPeople, removePerson } from './roster'

vi.mock('@/db/client', () => import('@/test/db'))

const NOW = '2026-05-21T23:47:13.000Z'
const PSY = 'crs_psy101' // Maya teaches it. Donna and Carl take it.
const MAT = 'crs_mat201' // Nobody teaches it. Donna takes it.

type People = Parameters<typeof enrollPeople>[1]
let people: Actor[]
const person = (id: string) => people.find((p) => p.id === id)!
const enroll = (input: Partial<People> = {}, as = 'usr_maya') =>
  enrollPeople(
    person(as),
    { courseId: PSY, role: 'student', emails: ['anisha.b@olivelx.edu'], ...input },
    NOW,
  )
const remove = (userId: string, courseId = PSY, as = 'usr_maya') =>
  removePerson(person(as), { courseId, userId }, NOW)

const everyRow = () => getDb().select().from(enrollments).orderBy(enrollments.id)
const allBut = async (id: string) => (await everyRow()).filter((row) => row.id !== id)
const written = <T>(result: Result<T>): T => {
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.refusal)}`)
  return result.value
}
const refuses = async (refusal: Refusal, attempt: () => Promise<Result<unknown>>) => {
  const before = await everyRow()
  expect(await attempt()).toEqual({ ok: false, refusal })
  expect(await everyRow()).toEqual(before)
  // Throws when the sentence has a gap the refusal does not fill.
  if (refusal.message) say(refusal.message, refusal.values)
}

beforeAll(migrateDatabase)
beforeEach(async () => {
  await emptyDatabase()
  await loadDemo(getDb())
  people = await getDb().query.users.findMany()
})

describe('enrolling people', () => {
  it('adds whoever has an account and is not in the course, and says what came of the rest', async () => {
    const carl = and(eq(enrollments.userId, 'usr_carl'), eq(enrollments.courseId, PSY))
    await getDb().update(enrollments).set({ role: 'ta' }).where(carl)
    const before = await everyRow()
    const { enrolled, already, unknown } = written(
      await enroll({
        emails: [
          ' Nobody@olivelx.edu',
          'Carl.W@olivelx.edu',
          '',
          'anisha.b@olivelx.edu',
          'ANISHA.B@olivelx.edu ',
          'noone@olivelx.edu',
        ],
      }),
    )
    expect(enrolled).toEqual([
      {
        id: enrolled[0]!.id,
        orgId: person('usr_maya').orgId,
        userId: 'usr_anisha',
        courseId: PSY,
        role: 'student',
        enrolledAt: NOW,
      },
    ])
    expect(already).toEqual(['carl.w@olivelx.edu'])
    expect(unknown).toEqual(['nobody@olivelx.edu', 'noone@olivelx.edu'])
    // Carl still assists: being listed again does not make him a student.
    expect(await allBut(enrolled[0]!.id)).toEqual(before)
  })

  it('makes an educator or an administrator an instructor', async () => {
    const { enrolled } = written(
      await enroll({ role: 'instructor', emails: ['tomas.r@olivelx.edu'] }),
    )
    expect(enrolled).toMatchObject([{ userId: 'usr_tomas', role: 'instructor' }])
  })

  const many = (n: number) => Array.from({ length: n }, (_, i) => `new${i}@olivelx.edu`)
  it.each<[string, Partial<People>, Refusal]>([
    ['another role', { role: 'ta' }, { code: 'invalid', message: 'teaching.roster.role' }],
    ['no addresses', { emails: [' ', ''] }, { code: 'invalid', message: 'teaching.roster.nobody' }],
    [
      'too many addresses',
      { emails: many(501) },
      { code: 'invalid', message: 'teaching.roster.tooMany', values: { maximum: 500 } },
    ],
    [
      'a learner as an instructor, with anyone beside them',
      { role: 'instructor', emails: ['tomas.r@olivelx.edu', 'anisha.b@olivelx.edu'] },
      {
        code: 'conflict',
        message: 'teaching.roster.learner',
        values: { name: 'Anisha Bowes' },
      },
    ],
    [
      'only people already in the course',
      { emails: ['carl.w@olivelx.edu'] },
      { code: 'conflict', message: 'teaching.roster.already' },
    ],
    [
      'nobody new, when some have no account',
      { emails: ['x@olivelx.edu', 'carl.w@olivelx.edu', 'y@olivelx.edu'] },
      {
        code: 'not_found',
        message: 'teaching.roster.unknown',
        values: { emails: 'x@olivelx.edu, y@olivelx.edu' },
      },
    ],
  ])('refuses %s', (_what, input, refusal) => refuses(refusal, () => enroll(input)))

  it('counts an address given twice once toward the most at a time', async () => {
    const emails = ['anisha.b@olivelx.edu', ...many(499), 'NEW7@olivelx.edu']
    expect(written(await enroll({ emails })).unknown).toHaveLength(499)
  })
})

describe('removing someone', () => {
  it('takes them out of that course only, and answers with what they had', async () => {
    const id = `enr_donna_${PSY}`
    const before = await everyRow()
    const others = await allBut(id)
    expect(written(await remove('usr_donna'))).toEqual(before.find((row) => row.id === id))
    expect(await everyRow()).toEqual(others)
  })

  it('has nothing to take away from someone who is not in the course', async () => {
    const before = await everyRow()
    expect(written(await remove('usr_anisha'))).toBeNull()
    expect(await everyRow()).toEqual(before)
  })

  it('keeps the last instructor, and not the last but one', async () => {
    const message = 'teaching.roster.lastInstructor'
    await refuses({ code: 'conflict', message }, () => remove('usr_maya'))
    await enroll({ role: 'instructor', emails: ['tomas.r@olivelx.edu'] })
    expect(written(await remove('usr_maya'))).toMatchObject({ userId: 'usr_maya' })
  })
})

describe('a course the actor does not teach', () => {
  /** Every one answers alike, whatever else is wrong with the input. */
  const isUnknown = async (courseId: string, as: string) => {
    const attempts = [
      () => enroll({ courseId }, as),
      () => enroll({ courseId, emails: [] }, as),
      () => remove('usr_donna', courseId, as),
    ]
    for (const attempt of attempts) await refuses({ code: 'not_found' }, attempt)
  }

  it('does not exist for them, and neither does one that never did', async () => {
    await isUnknown(MAT, 'usr_maya')
    await isUnknown(PSY, 'usr_donna') // Takes it.
    await isUnknown('crs_nowhere', 'usr_tomas')
  })

  it('includes one they teach, once they are a learner', async () => {
    await getDb().update(users).set({ role: 'learner' }).where(eq(users.id, 'usr_maya'))
    people = await getDb().query.users.findMany()
    await isUnknown(PSY, 'usr_maya')
  })

  it('is nowhere in the institution for an administrator', async () => {
    expect((await enroll({ courseId: MAT }, 'usr_tomas')).ok).toBe(true)
    expect((await remove('usr_donna', MAT, 'usr_tomas')).ok).toBe(true)
  })
})
