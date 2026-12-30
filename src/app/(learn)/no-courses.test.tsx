import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { loadDemoDatabase } from '@/test/db'
import CoursesPage from './courses/page'
import DashboardPage from './dashboard/page'
import GradesPage from './grades/page'
import PlannerPage from './planner/page'

vi.mock('@/db/client', () => import('@/test/db'))
vi.mock('@/server/clock', () => ({ requestNow: () => '2026-05-20T10:00:00.000Z' }))
// The demo administrator is enrolled in nothing.
vi.mock('@/server/auth/current-user', () => ({ requireUser: async () => ({ id: 'usr_tomas' }) }))
beforeAll(loadDemoDatabase)

describe('someone enrolled in nothing', () => {
  it('sees the week without a term to number it by', async () => {
    render(await DashboardPage())
    expect(screen.getByText('May 18–24')).toBeInTheDocument()
    expect(screen.getByText('Nothing scheduled this week')).toBeInTheDocument()
  })

  it('sees an empty course list with no filter to use on it', async () => {
    render(await CoursesPage())
    expect(screen.getByText('0 courses')).toBeInTheDocument()
    expect(screen.getByText('No courses yet')).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).toBeNull()
  })

  it('sees a gradebook that says why it is empty', async () => {
    render(await GradesPage({ searchParams: Promise.resolve({}) }))
    expect(screen.getByText('No courses yet')).toBeInTheDocument()
  })

  it('sees an empty planner', async () => {
    render(await PlannerPage({ searchParams: Promise.resolve({}) }))
    expect(screen.getByText('Wednesday, 20 May 2026')).toBeInTheDocument()
  })
})
