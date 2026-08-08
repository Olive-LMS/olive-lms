import { describe, expect, it } from 'vitest'
import { REFERENCE_NOW } from '@/fixtures/now'
import { CURRENT_USER_ID } from '@/fixtures/users'
import { lessonHref } from '@/lib/routes'
import { getDashboard } from './dashboard'

describe('getDashboard', () => {
  it('labels the current week', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW)
    expect(view.weekLabel).toBe('Week 7 · May 18–24')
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

  it('does not leak another learner\'s activity onto this one\'s dashboard', async () => {
    // act_anisha_overdue_1 belongs to usr_anisha, not CURRENT_USER_ID. If
    // getDashboard ever stopped filtering activityEvents by userId, this row
    // and act_carl_teamwork_1 would both appear alongside Donna's five and
    // push the count to seven.
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW)
    expect(view.activity.some((row) => row.id === 'act_anisha_overdue_1')).toBe(false)
  })

  it('points continueLesson at the lesson Donna is partway through', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW)
    expect(view.continueLesson?.href).toBe(lessonHref('crs_psy101', 'unit_psy101_6', 'lsn_psy101_6_2'))
  })

  it('returns view models, not fixture rows', async () => {
    const view = await getDashboard(CURRENT_USER_ID, REFERENCE_NOW)
    const lesson = view.columns[0]!.lessons[0]!
    expect(lesson).not.toHaveProperty('unitId')
    expect(lesson).not.toHaveProperty('durationSeconds')
    expect(lesson.href).toMatch(/^\/courses\/.+\/units\/.+\/lessons\/.+$/)
  })
})
