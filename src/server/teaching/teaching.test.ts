// @vitest-environment node
import { and, asc, eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import {
  courses,
  gradeCategories,
  gradeItems,
  grades,
  lessonProgress,
  lessons,
  organizations,
  terms,
  units,
  users,
} from '@/db/schema'
import { REFERENCE_NOW } from '@/fixtures/now'
import { enrolledCourses, isEnrolled } from '@/server/queries/enrollment'
import { getDashboard } from '@/server/queries/dashboard'
import { taughtCourses } from '@/server/queries/taught-courses'
import { getMarkbook, getOutline, getRoster } from '@/server/queries/teaching'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { addTerm, updateTerm } from '../admin/term-actions'
import * as content from './content-actions'
import * as course from './course-actions'
import * as grading from './grading-actions'
import * as material from './material-actions'
import * as roster from './roster-actions'

vi.mock('@/db/client', () => import('@/test/db'))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`)
  },
  notFound: () => {
    throw new Error('not found')
  },
}))
vi.mock('@/server/clock', () => ({ requestNow: () => '2026-05-20T10:00:00.000Z' }))

const who = vi.hoisted(() => ({ id: 'usr_maya' }))
vi.mock('@/server/auth/current-user', async () => {
  const { eq: is } = await import('drizzle-orm')
  const { users: people } = await import('@/db/schema')
  const requireUser = async () =>
    (await getDb().select().from(people).where(is(people.id, who.id)))[0]
  return {
    requireUser,
    requireRole: async (...roles: string[]) => {
      const user = await requireUser()
      if (!roles.includes(user!.role)) throw new Error('not found')
      return user
    },
  }
})

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}
type Action = typeof content.addUnit
const run = (action: Action, fields: Record<string, string>) => action({}, form(fields))

const PSY = 'crs_psy101'
const MAT = 'crs_mat201' // Maya does not teach this one.

beforeAll(migrateDatabase)
beforeEach(async () => {
  who.id = 'usr_maya'
  await emptyDatabase()
  await loadDemo(getDb())
})

/** A new, empty course of Maya's, so a test can count from nothing. */
async function newCourse(): Promise<string> {
  const [term] = await getDb().select().from(terms)
  const created = run(course.createCourse, { code: 'NEW1', name: 'New', termId: term!.id })
  const { message } = (await created.catch((e: Error) => e)) as Error
  return message.split('course=')[1]!
}
const outline = async (id: string) =>
  (await getOutline(id, 'UTC')).map((u) => [u.ordinal, u.title, ...u.lessons.map((l) => l.title)])

describe('whose course it is', () => {
  it('gives an educator the courses they instruct and an administrator all of them', async () => {
    const as = async (id: string) => {
      const [user] = await getDb().select().from(users).where(eq(users.id, id))
      return (await taughtCourses(user!)).map((c) => c.code)
    }
    expect(await as('usr_maya')).toEqual(['PSY101', 'SOC101'])
    expect(await as('usr_tomas')).toHaveLength(6)
    // Donna is a student in all six, which is not teaching them.
    expect(await as('usr_donna')).toEqual([])
  })

  it('keeps an administrator out of another institution’s courses', async () => {
    const [other] = await getDb()
      .insert(organizations)
      .values({ name: 'Other', slug: 'other' })
      .returning()
    const [term] = await getDb()
      .insert(terms)
      .values({ orgId: other!.id, name: 'T', startsOn: '2026-01-01', endsOn: '2026-02-01' })
      .returning()
    await getDb()
      .insert(courses)
      .values({ id: 'crs_other', orgId: other!.id, termId: term!.id, code: 'X', name: 'X' })
    who.id = 'usr_tomas'
    await expect(run(content.addUnit, { courseId: 'crs_other', title: 'Mine' })).rejects.toThrow(
      'not found',
    )
    const created = await run(course.createCourse, { code: 'Y', name: 'Y', termId: term!.id })
    expect(created.error).toBe('Choose a term.')
  })

  it('refuses every action on a course someone does not teach, and changes nothing', async () => {
    const before = JSON.stringify([await getOutline(MAT, 'UTC'), await getRoster(MAT)])
    const [unit] = await getOutline(MAT, 'UTC')
    const [item] = await getDb().select().from(gradeItems).where(eq(gradeItems.courseId, MAT))
    const fields = {
      courseId: MAT,
      unitId: unit!.id,
      lessonId: unit!.lessons[0]!.id,
      itemId: item!.id,
      userId: 'usr_donna',
      title: 'Hijacked',
      direction: 'down',
    }
    for (const actions of [content, material, roster, grading]) {
      for (const action of Object.values(actions)) {
        await expect(run(action, fields)).rejects.toThrow('not found')
      }
    }
    expect(JSON.stringify([await getOutline(MAT, 'UTC'), await getRoster(MAT)])).toBe(before)
  })

  it('cannot be got round by naming one’s own course and somebody else’s rows', async () => {
    const [unit] = await getOutline(MAT, 'UTC')
    const lesson = unit!.lessons[0]!
    const [item] = await getDb().select().from(gradeItems).where(eq(gradeItems.courseId, MAT))
    const mine = { courseId: PSY }
    const lessonFields = { title: 'Hijacked', kind: 'reading', length: '1' }
    const itemFields = { name: 'Hijacked', points: '1', due: '2026-06-01' }
    const attempts = [
      run(content.updateUnit, { ...mine, unitId: unit!.id, title: 'Hijacked' }),
      run(content.moveUnit, { ...mine, unitId: unit!.id, direction: 'down' }),
      run(content.deleteUnit, { ...mine, unitId: unit!.id }),
      run(content.addUnit, { ...mine, title: 'New', release: `after:${unit!.id}` }),
      run(content.addLesson, { ...mine, unitId: unit!.id, ...lessonFields }),
      run(content.updateLesson, { ...mine, lessonId: lesson.id, ...lessonFields }),
      run(content.moveLesson, { ...mine, lessonId: lesson.id, direction: 'down' }),
      run(content.deleteLesson, { ...mine, lessonId: lesson.id }),
      run(grading.updateCategory, {
        ...mine,
        categoryId: item!.categoryId,
        name: 'Hijacked',
        weight: '1',
      }),
      run(grading.deleteCategory, { ...mine, categoryId: item!.categoryId }),
      run(grading.addItem, { ...mine, categoryId: item!.categoryId, ...itemFields }),
      run(grading.updateItem, {
        ...mine,
        itemId: item!.id,
        categoryId: 'gcat_psy101_final',
        ...itemFields,
      }),
      run(grading.deleteItem, { ...mine, itemId: item!.id }),
      run(grading.saveMarks, { ...mine, itemId: item!.id, 'mark:usr_donna': '1' }),
    ]
    // The reason matters: a row that was found and then refused for something
    // else, such as already having marks, was found when it should not be.
    for (const attempt of attempts) {
      expect((await attempt).error).toMatch(
        /no longer in this course|Choose a category|can’t move any further/,
      )
    }
    expect(JSON.stringify(await getOutline(MAT, 'UTC'))).not.toContain('Hijacked')
  })

  it('is not teaching for someone enrolled as a student', async () => {
    await getDb().update(users).set({ role: 'educator' }).where(eq(users.id, 'usr_donna'))
    who.id = 'usr_donna'
    await expect(run(content.addUnit, { courseId: PSY, title: 'Mine' })).rejects.toThrow(
      'not found',
    )
  })
})

describe('a course', () => {
  it('starts as a draft that its maker teaches and can see', async () => {
    const id = await newCourse()
    expect(await getRoster(id)).toMatchObject([{ userId: 'usr_maya', role: 'instructor' }])
    expect(await isEnrolled('usr_maya', id)).toBe(true)
  })

  it('is hidden from its students until it is published, and again when it is not', async () => {
    const id = await newCourse()
    await run(roster.enrollPeople, { courseId: id, role: 'student', emails: 'carl.w@olivelx.edu' })
    const sees = async () =>
      (await isEnrolled('usr_carl', id)) &&
      (await enrolledCourses('usr_carl')).some((c) => c.id === id)

    expect(await sees()).toBe(false)
    await run(course.publishCourse, { courseId: id })
    expect(await sees()).toBe(true)
    await run(course.unpublishCourse, { courseId: id })
    expect(await sees()).toBe(false)
  })

  it('takes its lessons off the dashboard while it is a draft', async () => {
    expect((await getDashboard('usr_donna', REFERENCE_NOW, 'UTC')).continueLesson).not.toBeNull()
    await run(course.unpublishCourse, { courseId: PSY })
    const view = await getDashboard('usr_donna', REFERENCE_NOW, 'UTC')
    expect(view.continueLesson).toBeNull()
    expect(view.columns).toEqual([])
  })

  it('refuses a code already used in that term, when made or renamed', async () => {
    const [term] = await getDb().select().from(terms)
    const clash = { code: 'PSY101', name: 'Again', termId: term!.id }
    expect((await run(course.createCourse, clash)).error).toMatch(/already a course called PSY101/)
    const renamed = await run(course.updateCourse, { courseId: 'crs_soc101', ...clash })
    expect(renamed.error).toMatch(/already a course called PSY101/)
  })
})

describe('the outline', () => {
  it('numbers what is added, moved and deleted without a gap', async () => {
    const id = await newCourse()
    for (const title of ['A', 'B', 'C']) await run(content.addUnit, { courseId: id, title })
    const [a, b] = await getOutline(id, 'UTC')
    await run(content.moveUnit, { courseId: id, unitId: a!.id, direction: 'down' })
    expect(await outline(id)).toEqual([
      [1, 'B'],
      [2, 'A'],
      [3, 'C'],
    ])
    await run(content.deleteUnit, { courseId: id, unitId: b!.id })
    expect(await outline(id)).toEqual([
      [1, 'A'],
      [2, 'C'],
    ])
    const stuck = await run(content.moveUnit, { courseId: id, unitId: a!.id, direction: 'up' })
    expect(stuck.error).toMatch(/any further/)
  })

  it('keeps lessons in their own unit’s order', async () => {
    const id = await newCourse()
    for (const title of ['A', 'B']) await run(content.addUnit, { courseId: id, title })
    const [a, b] = await getOutline(id, 'UTC')
    const add = (unitId: string, title: string) =>
      run(content.addLesson, { courseId: id, unitId, title, kind: 'reading', length: '5' })
    await add(a!.id, 'a1')
    await add(b!.id, 'b1')
    await add(a!.id, 'a2')
    const a2 = (await getOutline(id, 'UTC'))[0]!.lessons[1]!
    expect(a2.ordinal).toBe(2)
    await run(content.moveLesson, { courseId: id, lessonId: a2.id, direction: 'up' })
    expect(await outline(id)).toEqual([
      [1, 'A', 'a2', 'a1'],
      [2, 'B', 'b1'],
    ])
  })

  it('refuses a release rule that would leave units waiting for each other', async () => {
    const id = await newCourse()
    for (const title of ['A', 'B', 'C']) await run(content.addUnit, { courseId: id, title })
    const [a, b, c] = await getOutline(id, 'UTC')
    const opens = (unit: { id: string; title: string }, after: { id: string }) =>
      run(content.updateUnit, {
        courseId: id,
        unitId: unit.id,
        title: unit.title,
        release: `after:${after.id}`,
      })
    expect((await opens(b!, a!)).error).toBeUndefined()
    expect((await opens(c!, b!)).error).toBeUndefined()
    expect((await opens(a!, c!)).error).toMatch(/already waits/)
    expect((await opens(a!, a!)).error).toMatch(/already waits/)
    // And the unit something waits for cannot be deleted from under it.
    const gone = await run(content.deleteUnit, { courseId: id, unitId: a!.id })
    expect(gone.error).toMatch(/“B” opens after this unit/)
  })

  it('swaps one kind of release for another cleanly', async () => {
    const id = await newCourse()
    await run(content.addUnit, {
      courseId: id,
      title: 'A',
      release: 'onDate',
      releaseOn: '2026-06-01',
    })
    const [a] = await getOutline(id, 'UTC')
    expect(a).toMatchObject({ release: 'onDate', releaseOn: '2026-06-01' })
    // The date box still holds a date; the choice above it no longer uses it.
    const fields = { courseId: id, unitId: a!.id, title: 'A', releaseOn: '2026-06-01' }
    await run(content.updateUnit, { ...fields, release: 'immediate' })
    expect((await getOutline(id, 'UTC'))[0]).toMatchObject({ release: 'immediate', releaseOn: '' })
    const undated = await run(content.updateUnit, { ...fields, release: 'onDate', releaseOn: '' })
    expect(undated.error).toMatch(/date/)
  })

  it('refuses a choice of release that the form does not offer', async () => {
    const fields = { courseId: PSY, title: 'New', releaseOn: '2026-06-01' }
    for (const [release, error] of [
      ['never', 'Choose when it opens.'],
      ['after:', 'That is no longer in this course. Reload the page.'],
    ] as const) {
      expect(await run(content.addUnit, { ...fields, release })).toEqual({ error })
    }
  })

  it('reads what is typed about a lesson', async () => {
    const LESSON = 'lsn_psy101_7_2'
    const typed = { courseId: PSY, lessonId: LESSON, title: 'Dreams', kind: 'quiz' }
    const kept = async () => (await getDb().select().from(lessons).where(eq(lessons.id, LESSON)))[0]
    await run(content.updateLesson, { ...typed, subtitle: 'Or not', length: '12:34' })
    const read = { title: 'Dreams', subtitle: 'Or not', kind: 'quiz', durationSeconds: 754 }
    // A box that is not ticked sends nothing.
    expect(await kept()).toMatchObject({ ...read, required: false })
    await run(content.updateLesson, { ...typed, length: '7', required: 'on' })
    expect(await kept()).toMatchObject({ subtitle: '', durationSeconds: 420, required: true })
    const wordy = await run(content.updateLesson, { ...typed, length: '7', title: 'x'.repeat(201) })
    expect(wordy.error).toBe('Keep the title to 200 characters.')
    for (const length of ['', 'an hour']) {
      const { error } = await run(content.updateLesson, { ...typed, length })
      expect(error).toBe('Enter the length in minutes, like 12, or as 12:30.')
    }
  })

  it('will not delete what a student has worked on', async () => {
    const [worked] = await getDb().select().from(lessonProgress).limit(1)
    const [lesson] = await getDb().select().from(lessons).where(eq(lessons.id, worked!.lessonId))
    const [unit] = await getDb().select().from(units).where(eq(units.id, lesson!.unitId))
    who.id = 'usr_tomas'
    const at = { courseId: unit!.courseId }
    const refused = await run(content.deleteLesson, { ...at, lessonId: lesson!.id })
    expect(refused.error).toMatch(/worked on/)
    // Free the unit of anything waiting on it, so progress is the only reason left.
    await getDb()
      .update(units)
      .set({ releaseKind: 'immediate', releaseAfterUnitId: null })
      .where(eq(units.courseId, unit!.courseId))
    const kept = await run(content.deleteUnit, { ...at, unitId: unit!.id })
    expect(kept.error).toMatch(/worked on/)
    expect(await getDb().$count(lessons, eq(lessons.id, lesson!.id))).toBe(1)
  })
})

describe('the roster', () => {
  const enroll = (emails: string, role = 'student') =>
    run(roster.enrollPeople, { courseId: PSY, emails, role })

  it('enrolls everyone it can and names the addresses it cannot', async () => {
    const state = await enroll('Anisha.B@olivelx.edu, carl.w@olivelx.edu\nnobody@olivelx.edu')
    expect(state.done).toBe(
      'Enrolled 1 person. 1 already in this course. No account for nobody@olivelx.edu.',
    )
    expect((await getRoster(PSY)).map((p) => p.userId)).toContain('usr_anisha')
  })

  it('makes only educators instructors', async () => {
    const refused = await enroll('anisha.b@olivelx.edu tomas.r@olivelx.edu', 'instructor')
    expect(refused.error).toMatch(/Anisha Bowes is a learner/)
    expect(await getRoster(PSY)).toHaveLength(3)
    expect((await enroll('tomas.r@olivelx.edu', 'instructor')).done).toBeTruthy()
  })

  it('gives a removed student their marks back when they return', async () => {
    const markOf = async () =>
      (
        await getMarkbook((await getDb().select().from(courses).where(eq(courses.id, PSY)))[0]!)
      ).students.find((s) => s.userId === 'usr_carl')?.grade
    const before = await markOf()
    expect(before).toMatch(/%/)
    await run(roster.removePerson, { courseId: PSY, userId: 'usr_carl' })
    expect(await markOf()).toBeUndefined()
    expect(await isEnrolled('usr_carl', PSY)).toBe(false)
    await enroll('carl.w@olivelx.edu')
    expect(await markOf()).toBe(before)
  })

  it('keeps the last instructor', async () => {
    const refused = await run(roster.removePerson, { courseId: PSY, userId: 'usr_maya' })
    expect(refused.error).toMatch(/another instructor/)
    await enroll('tomas.r@olivelx.edu', 'instructor')
    const removed = await run(roster.removePerson, { courseId: PSY, userId: 'usr_maya' })
    expect(removed.done).toBeTruthy()
  })
})

describe('marking', () => {
  const ITEM = 'gitm_psy101_final_1' // Nobody has a mark on it.
  const save = (fields: Record<string, string>, itemId = ITEM) =>
    run(grading.saveMarks, { courseId: PSY, itemId, ...fields })
  const marks = async (itemId = ITEM) =>
    (
      await getDb()
        .select()
        .from(grades)
        .where(eq(grades.gradeItemId, itemId))
        .orderBy(asc(grades.userId))
    ).map((g) => [g.userId, g.points, g.feedback])

  it('saves marks and feedback, and leaves empty rows unmarked', async () => {
    const state = await save({
      'mark:usr_carl': '71.5',
      'feedback:usr_carl': 'Good',
      'mark:usr_donna': '',
    })
    expect(state.done).toBe('Saved 1 mark.')
    expect(await marks()).toEqual([['usr_carl', 71.5, 'Good']])
  })

  it('counts a zero as a mark, and clearing one takes it away', async () => {
    await save({ 'mark:usr_carl': '0' })
    expect(await marks()).toEqual([['usr_carl', 0, '']])
    await save({ 'mark:usr_carl': '', 'was:usr_carl': '0' })
    expect(await marks()).toEqual([])
  })

  it('saves nobody’s when one is wrong', async () => {
    for (const wrong of ['101', '-1', 'ten', '1e1']) {
      const state = await save({ 'mark:usr_carl': '50', 'mark:usr_donna': wrong })
      expect(state.error, wrong).toMatch(/Donna Leblanc’s mark has to be from 0 to 100/)
    }
    expect(await marks()).toEqual([])
  })

  it('will not undo a mark somebody else has made since', async () => {
    await save({ 'mark:usr_carl': '60' })
    // A page opened before that save still shows Carl with no mark.
    const state = await save({ 'mark:usr_carl': '40', 'was:usr_carl': '' })
    expect(state.error).toMatch(/Someone else has changed Carl Winkel’s mark/)
    expect(await marks()).toEqual([['usr_carl', 60, '']])
    // Leaving that row alone does not get in the way of another one.
    const other = await save({ 'mark:usr_carl': '', 'mark:usr_donna': '80' })
    expect(other.done).toBe('Saved 1 mark.')
    expect((await marks())[0]).toEqual(['usr_carl', 60, ''])
  })

  it('ignores someone who is not a student in the course', async () => {
    const state = await save({ 'mark:usr_anisha': '90', 'mark:usr_maya': '90' })
    expect(state.error).toBe('Nothing has changed.')
    expect(await marks()).toEqual([])
  })

  it('keeps an item and its category while either still holds something', async () => {
    const quiz = 'gitm_psy101_quiz_1'
    const [item] = await getDb().select().from(gradeItems).where(eq(gradeItems.id, quiz))
    const at = { courseId: PSY, itemId: quiz, categoryId: item!.categoryId }
    expect((await run(grading.deleteItem, at)).error).toMatch(/has marks/)
    expect((await run(grading.deleteCategory, at)).error).toMatch(/items in this category/)
    const cheaper = { ...at, name: item!.name, points: '1', due: item!.dueAt.slice(0, 10) }
    expect((await run(grading.updateItem, cheaper)).error).toMatch(/higher mark/)

    await getDb().delete(grades).where(eq(grades.gradeItemId, quiz))
    expect((await run(grading.deleteItem, at)).done).toBeTruthy()
    expect((await run(grading.deleteCategory, at)).done).toBeTruthy()
  })

  it('keeps the time work is due when only something else is edited', async () => {
    const [item] = await getDb().select().from(gradeItems).where(eq(gradeItems.id, ITEM))
    const fields = {
      courseId: PSY,
      itemId: ITEM,
      categoryId: item!.categoryId,
      name: 'Renamed',
      points: String(item!.pointsPossible),
    }
    const now = async () =>
      (await getDb().select().from(gradeItems).where(eq(gradeItems.id, ITEM)))[0]
    await run(grading.updateItem, { ...fields, due: item!.dueAt.slice(0, 10) })
    expect(await now()).toMatchObject({ name: 'Renamed', dueAt: item!.dueAt })
    await run(grading.updateItem, { ...fields, due: '2026-06-30' })
    expect(await now()).toMatchObject({ dueAt: '2026-06-30T23:59:00.000Z' })
  })

  it('gives every student in the class their own grade', async () => {
    const [psy] = await getDb().select().from(courses).where(eq(courses.id, PSY))
    const { students } = await getMarkbook(psy!)
    expect(students.map((s) => [s.name, s.grade])).toEqual([
      ['Carl Winkel', 'C− · 70%'],
      ['Donna Leblanc', 'B+ · 88%'],
    ])
  })

  it('refuses a weight that is not a percentage', async () => {
    for (const weight of ['', '-1', '101', 'lots']) {
      const state = await run(grading.addCategory, { courseId: PSY, name: 'X', weight })
      expect(state.error, weight).toBeTruthy()
    }
    const here = eq(gradeCategories.courseId, PSY)
    expect(await getDb().$count(gradeCategories, here)).toBe(4)
  })
})

describe('days in the institution’s zone', () => {
  const locate = (timeZone: string) => getDb().update(organizations).set({ timeZone })
  const EXAM = 'gitm_psy101_quiz_1'
  const itemOf = async (name: string) =>
    (await getDb().select().from(gradeItems).where(eq(gradeItems.name, name)))[0]!
  const unitOf = async (title: string) =>
    (await getDb().select().from(units).where(eq(units.title, title)))[0]!

  it.each([
    ['Asia/Dubai', '2026-03-05', '2026-03-05T19:59:00.000Z'],
    ['Asia/Kathmandu', '2026-12-31', '2026-12-31T18:14:00.000Z'],
    ['America/St_Johns', '2026-12-31', '2027-01-01T03:29:00.000Z'],
    ['America/New_York', '2026-11-01', '2026-11-02T04:59:00.000Z'],
  ])('in %s, work due on %s is due at %s', async (timeZone, due, dueAt) => {
    await locate(timeZone)
    const fields = { courseId: PSY, categoryId: (await categoryOf(EXAM))!, points: '10', due }
    expect((await run(grading.addItem, { ...fields, name: 'Essay' })).done).toBeTruthy()
    const { id, ...essay } = await itemOf('Essay')
    expect(essay.dueAt).toBe(dueAt)
    // Showing that day again and saving it moves nothing.
    await getDb()
      .update(gradeItems)
      .set({ dueAt: essay.dueAt.replace(':00.000Z', ':30.000Z') })
      .where(eq(gradeItems.id, id))
    await run(grading.updateItem, { ...fields, itemId: id, name: 'Essay' })
    expect((await itemOf('Essay')).dueAt).toBe(dueAt.replace(':00.000Z', ':30.000Z'))
  })
  const categoryOf = async (id: string) =>
    (await getDb().select().from(gradeItems).where(eq(gradeItems.id, id)))[0]?.categoryId

  it('opens a unit as its day begins, and leaves one alone that is saved with the same day', async () => {
    await locate('Asia/Kathmandu')
    const fields = { courseId: PSY, title: 'Dated', release: 'onDate', releaseOn: '2027-01-01' }
    await run(content.addUnit, fields)
    const { id, releaseAt } = await unitOf('Dated')
    expect(releaseAt).toBe('2026-12-31T18:15:00.000Z')
    const shown = (await getOutline(PSY, 'Asia/Kathmandu')).find((u) => u.id === id)
    expect(shown).toMatchObject({ releaseOn: '2027-01-01', releaseLabel: 'Opens 2027-01-01' })

    // A release stored for another time that day.
    const nine = '2027-01-01T03:15:00.000Z'
    await getDb().update(units).set({ releaseAt: nine }).where(eq(units.id, id))
    await run(content.updateUnit, { ...fields, unitId: id })
    expect((await unitOf('Dated')).releaseAt).toBe(nine)
    await run(content.updateUnit, { ...fields, unitId: id, releaseOn: '2027-01-02' })
    expect((await unitOf('Dated')).releaseAt).toBe('2027-01-01T18:15:00.000Z')
  })
})

describe('terms', () => {
  const autumn = { name: 'Autumn', startsOn: '2026-09-07', endsOn: '2026-12-18' }

  it('are the administrator’s to add and change', async () => {
    await expect(run(addTerm, autumn)).rejects.toThrow('not found')
    who.id = 'usr_tomas'
    expect((await run(addTerm, autumn)).done).toBeTruthy()
    const [term] = await getDb().select().from(terms).where(eq(terms.name, 'Autumn'))
    await run(updateTerm, { ...autumn, name: 'Fall', termId: term!.id })
    const renamed = and(eq(terms.id, term!.id), eq(terms.name, 'Fall'))
    expect(await getDb().$count(terms, renamed)).toBe(1)
  })

  it('cannot end before they start', async () => {
    who.id = 'usr_tomas'
    const state = await run(addTerm, { ...autumn, endsOn: '2026-09-01' })
    expect(state.error).toMatch(/before the first/)
  })
})
