import { beforeAll, describe, expect, it, vi } from 'vitest'
import { REFERENCE_NOW } from '@/fixtures/now'
import { CURRENT_USER_ID } from '@/fixtures/users'
import { lessonHref } from '@/lib/routes'
import { getCourseDetail } from './course-detail'
import { loadDemoDatabase } from '@/test/db'

vi.mock('@/db/client', () => import('@/test/db'))
beforeAll(loadDemoDatabase)

describe('getCourseDetail', () => {
  it('reports PSY101 at 70% complete with a B+ grade', async () => {
    const view = await getCourseDetail(CURRENT_USER_ID, 'crs_psy101', REFERENCE_NOW, 'UTC')
    expect(view!.progress).toBe(70)
    expect(view!.grade).toEqual({ percent: 88, letter: 'B+' })
  })

  it('reports PHY101 with no grade at all', async () => {
    const view = await getCourseDetail(CURRENT_USER_ID, 'crs_phy101', REFERENCE_NOW, 'UTC')
    expect(view!.grade).toBeNull()
  })

  it('lists PSY101’s eight units in ascending ordinal order with the parity states', async () => {
    const view = await getCourseDetail(CURRENT_USER_ID, 'crs_psy101', REFERENCE_NOW, 'UTC')
    expect(view!.units.map((u) => u.ordinal)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(view!.units.map((u) => u.state)).toEqual([
      'done',
      'done',
      'done',
      'done',
      'done',
      'current',
      'available',
      'locked',
    ])
  })

  it('gives exactly one unit a detail card, the current unit, pointing at its first incomplete lesson', async () => {
    const view = await getCourseDetail(CURRENT_USER_ID, 'crs_psy101', REFERENCE_NOW, 'UTC')
    const withDetail = view!.units.filter((u) => u.detail != null)
    expect(withDetail).toHaveLength(1)
    expect(withDetail[0]!.id).toBe('unit_psy101_6')
    expect(withDetail[0]!.detail!.href).toBe(
      lessonHref('crs_psy101', 'unit_psy101_6', 'lsn_psy101_6_2'),
    )
  })

  it("does not leak another learner's teamwork into this learner's rail", async () => {
    // act_carl_teamwork_1 belongs to usr_carl and names crs_psy101. `teamwork`
    // is deliberately not filtered by courseId — a learner's team activity
    // spans every course they are in — so userId is the only clause keeping
    // this row out, and it is `kind: 'teamwork'` so the kind clause does not
    // do the work instead.
    const view = await getCourseDetail(CURRENT_USER_ID, 'crs_psy101', REFERENCE_NOW, 'UTC')
    expect(view!.teamwork.map((r) => r.id)).not.toContain('act_carl_teamwork_1')
  })

  it("keeps another course's updates out of this course's rail", async () => {
    // act_donna_overdue_1 is Donna's own row, so the userId clause passes it;
    // it names crs_soc101 and is not teamwork, so only the courseId clause
    // stops SOC101's overdue notice rendering inside PSY101's updates.
    const view = await getCourseDetail(CURRENT_USER_ID, 'crs_psy101', REFERENCE_NOW, 'UTC')
    expect(view!.updates.map((row) => row.id)).not.toContain('act_donna_overdue_1')
  })

  it('lists two teamwork entries, each with a resolved actor name', async () => {
    const view = await getCourseDetail(CURRENT_USER_ID, 'crs_psy101', REFERENCE_NOW, 'UTC')
    expect(view!.teamwork).toHaveLength(2)
    for (const row of view!.teamwork) {
      expect(row.actorName).toEqual(expect.any(String))
      expect(row.actorName.length).toBeGreaterThan(0)
    }
    expect(view!.teamwork.map((r) => r.actorName).sort()).toEqual(['Anisha Bowes', 'Carl Winkel'])
  })

  it('returns null for an unknown course id', async () => {
    const view = await getCourseDetail(CURRENT_USER_ID, 'crs_does_not_exist', REFERENCE_NOW, 'UTC')
    expect(view).toBeNull()
  })

  it('returns null for a real course a learner is not enrolled in', async () => {
    // usr_anisha exists in src/fixtures/users.ts but has no row in
    // `enrollments` for any course, which is the only reason this gate can
    // be observed at all — crs_psy101 is a real, otherwise-visible course.
    // Without the enrollment gate this would return Donna's PSY101 view for
    // a learner who was never enrolled in it.
    const view = await getCourseDetail('usr_anisha', 'crs_psy101', REFERENCE_NOW, 'UTC')
    expect(view).toBeNull()
  })

  it("does not leak another learner's activity into this course's updates", async () => {
    // act_anisha_overdue_1 belongs to usr_anisha, not CURRENT_USER_ID, but
    // shares crs_soc101 with a real row of Donna's — so a query that filtered
    // `updates` by courseId alone, without also filtering by userId, would
    // wrongly let it through.
    const view = await getCourseDetail(CURRENT_USER_ID, 'crs_soc101', REFERENCE_NOW, 'UTC')
    expect(view!.updates.some((row) => row.id === 'act_anisha_overdue_1')).toBe(false)
  })

  it('counts how many days ago something was on the institution’s calendar', async () => {
    const now = '2026-05-21T22:00:00.000Z'
    const days = async (zone: string) => {
      const view = (await getCourseDetail(CURRENT_USER_ID, 'crs_soc101', now, zone))!
      const update = view.updates.find((row) => row.id === 'act_donna_overdue_1')!
      const message = view.teamwork.find((row) => row.id === 'act_donna_teamwork_carl')!
      return [update.ago.count, message.ago.count]
    }
    expect(await days('UTC')).toEqual([2, 1])
    expect(await days('Asia/Dubai')).toEqual([3, 2])
  })

  it('returns view models, not fixture rows', async () => {
    const view = await getCourseDetail(CURRENT_USER_ID, 'crs_psy101', REFERENCE_NOW, 'UTC')
    expect(view!.units[0]).not.toHaveProperty('release')
    expect(view!.teamwork[0]).not.toHaveProperty('actorId')
    expect(view!.teamwork[0]).not.toHaveProperty('userId')
    expect(view!.updates[0]).not.toHaveProperty('courseId')
  })

  it('puts the card on the first open unit when none is under way', async () => {
    // Carl has not begun PSY101, where every unit but the last is open.
    const view = await getCourseDetail('usr_carl', 'crs_psy101', REFERENCE_NOW, 'UTC')
    expect(view!.units.filter((u) => u.detail).map((u) => u.ordinal)).toEqual([1])
    expect(view!.units[0]!.detail!.href).toMatch(/lsn_psy101_1_1$/)
  })

  it('names every lesson of an open unit and none of a locked one', async () => {
    const view = await getCourseDetail(CURRENT_USER_ID, 'crs_psy101', REFERENCE_NOW, 'UTC')
    const lessons = (ordinal: number) =>
      view!.units.find((u) => u.ordinal === ordinal)!.lessons.map((l) => l.completed)
    expect(lessons(6)).toEqual([true, false, false])
    expect(lessons(7).length).toBeGreaterThan(0)
    expect(lessons(8)).toEqual([])
  })
})
