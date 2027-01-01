import { beforeAll, describe, expect, it, vi } from 'vitest'
import { REFERENCE_NOW } from '@/fixtures/now'
import { CURRENT_USER_ID } from '@/fixtures/users'
import { lessonHref } from '@/lib/routes'
import { getDashboard } from './dashboard'
import { getDb, loadDemoDatabase } from '@/test/db'
import { calendarEvents, enrollments, lessonProgress } from '@/db/schema'
import { and, eq } from 'drizzle-orm'

vi.mock('@/db/client', () => import('@/test/db'))
beforeAll(loadDemoDatabase)

describe('getDashboard', () => {
  it('labels the current week', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW, 'UTC')
    expect(view.week).toEqual({
      number: 7,
      start: '2026-05-18T00:00:00.000Z',
      end: '2026-05-24T00:00:00.000Z',
    })
  })

  it('builds one column per unit with events this week, both from PSY101', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW, 'UTC')
    expect(view.columns).toHaveLength(2)
    for (const column of view.columns) {
      expect(column.courseCode).toBe('PSY101')
    }
  })

  it('builds every lesson href with the shared lessonHref helper', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW, 'UTC')
    for (const column of view.columns) {
      for (const lesson of column.lessons) {
        expect(lesson.href).toBe(lessonHref(column.courseId, column.unitId, lesson.id))
      }
    }
  })

  it('reports the lesson Donna is partway through as in-progress at 35%', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW, 'UTC')
    const lesson = view.columns.flatMap((c) => c.lessons).find((l) => l.id === 'lsn_psy101_6_2')
    expect(lesson?.status).toBe('in-progress')
    expect(lesson?.progress).toBe(35)
  })

  it('lists five activity rows, each with a distinct body', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW, 'UTC')
    expect(view.activity).toHaveLength(5)
    expect(new Set(view.activity.map((row) => row.body)).size).toBe(5)
  })

  it("does not leak another learner's activity onto this one's dashboard", async () => {
    // act_anisha_overdue_1 belongs to usr_anisha, not CURRENT_USER_ID. If
    // getDashboard ever stopped filtering activityEvents by userId, this row
    // and act_carl_teamwork_1 would both appear alongside Donna's five and
    // push the count to seven.
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW, 'UTC')
    expect(view.activity.some((row) => row.id === 'act_anisha_overdue_1')).toBe(false)
  })

  it('points continueLesson at the lesson Donna is partway through', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW, 'UTC')
    expect(view.continueLesson?.href).toBe(
      lessonHref('crs_psy101', 'unit_psy101_6', 'lsn_psy101_6_2'),
    )
  })

  it("reports continueLesson's progress through that lesson, not through its course", async () => {
    // 1638 of lsn_psy101_6_2's 4680 seconds is 35%. PSY101 as a whole is at
    // 70% — the figure parity.test.ts pins and the course card shows — so the
    // two are far enough apart that a query filling this field from course
    // progress instead would be obvious here. The strip that renders it
    // announces this number, and once announced it as the course's.
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW, 'UTC')
    expect(view.continueLesson?.progress).toBe(35)
  })

  it('returns view models, not fixture rows', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW, 'UTC')
    const lesson = view.columns[0]!.lessons[0]!
    expect(lesson).not.toHaveProperty('unitId')
    expect(lesson).not.toHaveProperty('subtitle')
    expect(lesson.href).toMatch(/^\/courses\/.+\/units\/.+\/lessons\/.+$/)
  })
})

// These write to the database, so they come last and undo nothing.
describe('getDashboard as progress changes', () => {
  const row = (userId: string, lessonId: string, updatedAt: string) => ({
    userId,
    lessonId,
    positionSeconds: 60,
    completedAt: null,
    updatedAt,
  })

  async function orgId() {
    const [any] = await getDb().select().from(enrollments).limit(1)
    return any!.orgId
  }

  it('shows nobody else’s progress on the week’s lessons', async () => {
    // Carl shares PSY101 with Donna and has touched none of this week's lessons.
    const view = await getDashboard('usr_carl', REFERENCE_NOW, 'UTC')
    const lesson = view.columns.flatMap((c) => c.lessons).find((l) => l.id === 'lsn_psy101_6_2')
    expect(lesson).toMatchObject({ status: 'available', progress: 0 })
    expect(view.continueLesson).toBeNull()
  })

  it('continues whichever unfinished lesson was opened last', async () => {
    const org = await orgId()
    await getDb()
      .insert(lessonProgress)
      .values([
        { orgId: org, ...row('usr_carl', 'lsn_psy101_6_2', '2026-05-18T09:00:00.000Z') },
        { orgId: org, ...row('usr_carl', 'lsn_psy101_6_1', '2026-05-19T09:00:00.000Z') },
      ])
    const view = await getDashboard('usr_carl', REFERENCE_NOW, 'UTC')
    expect(view.continueLesson?.href).toContain('lsn_psy101_6_1')
  })

  it('offers nothing to continue in a course the learner has left', async () => {
    await getDb()
      .delete(enrollments)
      .where(and(eq(enrollments.userId, 'usr_carl'), eq(enrollments.courseId, 'crs_psy101')))
    const view = await getDashboard('usr_carl', REFERENCE_NOW, 'UTC')
    expect(view.continueLesson).toBeNull()
  })
})

describe('getDashboard in the institution’s zone', () => {
  const lessonsAt = async (now: string, zone: string) =>
    (await getDashboard(CURRENT_USER_ID, now, zone)).columns.flatMap((c) => c.lessons)

  it('dates the week from Monday there', async () => {
    const weekAt = async (now: string, zone: string) =>
      (await getDashboard(CURRENT_USER_ID, now, zone)).week
    const sundayEvening = '2026-05-24T18:20:00.000Z'
    expect(await weekAt(sundayEvening, 'UTC')).toMatchObject({ number: 7 })
    expect(await weekAt(sundayEvening, 'Asia/Kathmandu')).toEqual({
      number: 8,
      start: '2026-05-24T18:15:00.000Z',
      end: '2026-05-30T18:15:00.000Z',
    })
  })

  it('counts how many days ago something was on the calendar there', async () => {
    const overdue = async (zone: string) =>
      (await getDashboard(CURRENT_USER_ID, '2026-05-20T22:00:00.000Z', zone)).activity.find(
        (row) => row.id === 'act_donna_overdue_1',
      )!.ago
    expect(await overdue('UTC')).toEqual({ unit: 'yesterday', count: 1 })
    expect(await overdue('Asia/Dubai')).toEqual({ unit: 'day', count: 2 })
  })

  it('has no number outside a term, and still has its days', async () => {
    expect(
      (await getDashboard(CURRENT_USER_ID, '2027-12-31T19:00:00.000Z', 'Asia/Kathmandu')).week,
    ).toEqual({
      number: null,
      start: '2027-12-26T18:15:00.000Z',
      end: '2028-01-01T18:15:00.000Z',
    })
  })

  it('starts and ends the week at midnight there', async () => {
    // Moved to 23:30 on Sunday 17 May in Kathmandu, which is that Sunday in UTC too,
    // and to 00:30 on the Monday, which is not yet Monday in UTC.
    const move = (id: string, startsAt: string) =>
      getDb().update(calendarEvents).set({ startsAt }).where(eq(calendarEvents.lessonId, id))
    const [sunday, monday] = ['lsn_psy101_6_1', 'lsn_psy101_6_2']
    await move(sunday!, '2026-05-17T17:45:00.000Z')
    await move(monday!, '2026-05-17T18:45:00.000Z')
    const ids = async (now: string, zone: string) =>
      (await lessonsAt(now, zone)).map((l) => l.id).filter((id) => id === sunday || id === monday)

    expect(await ids(REFERENCE_NOW, 'Asia/Kathmandu')).toEqual([monday])
    expect(await ids(REFERENCE_NOW, 'UTC')).toEqual([])
    // And once that Monday has begun, or just before it has.
    expect(await ids('2026-05-17T18:45:00.000Z', 'Asia/Kathmandu')).toEqual([monday])
    expect(await ids('2026-05-17T17:45:00.000Z', 'Asia/Kathmandu')).toEqual([sunday])
  })
})
