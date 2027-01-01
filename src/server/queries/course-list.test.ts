import { beforeAll, describe, expect, it, vi } from 'vitest'
import { REFERENCE_NOW } from '@/fixtures/now'
import { CURRENT_USER_ID } from '@/fixtures/users'
import { getCourseList } from './course-list'
import { loadDemoDatabase } from '@/test/db'

vi.mock('@/db/client', () => import('@/test/db'))
beforeAll(loadDemoDatabase)

const EXPECTED = [
  {
    code: 'PSY101',
    progress: 70,
    states: ['done', 'done', 'done', 'done', 'done', 'current', 'available', 'locked'],
  },
  { code: 'SOC101', progress: 45, states: ['done', 'done', 'current', 'locked'] },
  { code: 'MAT201', progress: 28, states: ['done', 'current', 'locked'] },
  { code: 'PHY101', progress: 12, states: ['current', 'locked'] },
  { code: 'PHI102', progress: 0, states: ['available'] },
  { code: 'POL101', progress: 0, states: ['available'] },
]

describe('getCourseList', () => {
  it('lists all six courses in the design order', async () => {
    const view = await getCourseList(CURRENT_USER_ID, REFERENCE_NOW, 'UTC')
    expect(view.courses.map((c) => c.code)).toEqual(EXPECTED.map((e) => e.code))
  })

  it('names the active term', async () => {
    const view = await getCourseList(CURRENT_USER_ID, REFERENCE_NOW, 'UTC')
    expect(view.termName).toBe('2026 Spring term')
  })

  it.each(EXPECTED)('reports $code at $progress% complete', async ({ code, progress }) => {
    const view = await getCourseList(CURRENT_USER_ID, REFERENCE_NOW, 'UTC')
    const course = view.courses.find((c) => c.code === code)
    expect(course?.progress).toBe(progress)
  })

  it.each(EXPECTED)('gives $code the unit states the journey draws', async ({ code, states }) => {
    const view = await getCourseList(CURRENT_USER_ID, REFERENCE_NOW, 'UTC')
    const course = view.courses.find((c) => c.code === code)
    expect(course?.units.map((u) => u.state)).toEqual(states)
  })

  it('links each course to /courses/<id>', async () => {
    const view = await getCourseList(CURRENT_USER_ID, REFERENCE_NOW, 'UTC')
    for (const course of view.courses) {
      expect(course.href).toBe(`/courses/${course.id}`)
    }
  })
})
