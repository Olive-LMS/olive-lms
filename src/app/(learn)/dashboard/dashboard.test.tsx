import { beforeAll, describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { loadDemoDatabase } from '@/test/db'
import DashboardPage from './page'

vi.mock('@/db/client', () => import('@/test/db'))
vi.mock('@/server/clock', () => ({ requestNow: () => '2026-05-20T10:00:00.000Z' }))
vi.mock('@/server/auth/current-user', () => ({ requireUser: async () => ({ id: 'usr_donna' }) }))
beforeAll(loadDemoDatabase)

describe('DashboardPage', () => {
  it('renders the current week label and one column per scheduled unit, titled from the fixtures', async () => {
    render(await DashboardPage())
    expect(screen.getByText('Week 7 · May 18–24')).toBeInTheDocument()
    // Both real unit titles from src/fixtures/content.ts, not placeholder
    // copy — PSY101's unit 6 and unit 7 are the only units with calendar
    // events in REFERENCE_NOW's week (see src/fixtures/activity.ts).
    expect(
      screen.getByRole('heading', { level: 2, name: 'Early intervention in Psychotherapy' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 2, name: 'Therapeutic Approaches and Outcomes' }),
    ).toBeInTheDocument()
  })
})
