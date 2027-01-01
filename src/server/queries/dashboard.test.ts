import { beforeAll, describe, expect, it, vi } from 'vitest'
import { REFERENCE_NOW } from '@/fixtures/now'
import { CURRENT_USER_ID } from '@/fixtures/users'
import { lessonHref } from '@/lib/routes'
import { getDashboard } from './dashboard'
import { getDb, loadDemoDatabase } from '@/test/db'
import { enrollments, lessonProgress } from '@/db/schema'
import { and, eq } from 'drizzle-orm'

vi.mock('@/db/client', () => import('@/test/db'))
beforeAll(loadDemoDatabase)

describe('getDashboard', () => {
  it('labels the current week', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW)
    expect(view.week).toEqual({ number: 7, dates: 'May 18–24' })
  })

  it('builds one column per unit with events this week, both from PSY101', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW)
    expect(view.columns).toHaveLength(2)
    for (const column of view.columns) {
      expect(column.courseCode).toBe('PSY101')
    }
  })

  it('builds every lesson href with the shared lessonHref helper', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW)
    for (const column of view.columns) {
      for (const lesson of column.lessons) {
        expect(lesson.href).toBe(lessonHref(column.courseId, column.unitId, lesson.id))
      }
    }
  })

  it('reports the lesson Donna is partway through as in-progress at 35%', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW)
    const lesson = view.columns.flatMap((c) => c.lessons).find((l) => l.id === 'lsn_psy101_6_2')
    expect(lesson?.status).toBe('in-progress')
    expect(lesson?.progress).toBe(35)
  })

  it('lists five activity rows, each with a distinct body', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW)
    expect(view.activity).toHaveLength(5)
    expect(new Set(view.activity.map((row) => row.body)).size).toBe(5)
  })

  it("does not leak another learner's activity onto this one's dashboard", async () => {
    // act_anisha_overdue_1 belongs to usr_anisha, not CURRENT_USER_ID. If
    // getDashboard ever stopped filtering activityEvents by userId, this row
    // and act_carl_teamwork_1 would both appear alongside Donna's five and
    // push the count to seven.
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW)
    expect(view.activity.some((row) => row.id === 'act_anisha_overdue_1')).toBe(false)
  })

  it('points continueLesson at the lesson Donna is partway through', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW)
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
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW)
    expect(view.continueLesson?.progress).toBe(35)
  })

  it('returns view models, not fixture rows', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW)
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
    const view = await getDashboard('usr_carl', REFERENCE_NOW)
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
    const view = await getDashboard('usr_carl', REFERENCE_NOW)
    expect(view.continueLesson?.href).toContain('lsn_psy101_6_1')
  })

  it('offers nothing to continue in a course the learner has left', async () => {
    await getDb()
      .delete(enrollments)
      .where(and(eq(enrollments.userId, 'usr_carl'), eq(enrollments.courseId, 'crs_psy101')))
    const view = await getDashboard('usr_carl', REFERENCE_NOW)
    expect(view.continueLesson).toBeNull()
  })
})
