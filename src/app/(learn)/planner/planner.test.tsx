import { render, screen } from '@/test/render'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { organizations } from '@/db/schema'
import { demoUser, getDb, loadDemoDatabase } from '@/test/db'
import PlannerPage from './page'

vi.mock('@/db/client', () => import('@/test/db'))
vi.mock('@/server/clock', () => ({ requestNow: () => '2026-05-20T10:00:00.000Z' }))
vi.mock('@/server/auth/current-user', () => ({ requireUser: () => demoUser('usr_donna') }))
beforeAll(loadDemoDatabase)

const renderPage = async (params: { view?: string; date?: string; kind?: string } = {}) =>
  render(await PlannerPage({ searchParams: Promise.resolve(params) }))

describe('PlannerPage', () => {
  it('defaults to today’s day view, with every event on screen', async () => {
    await renderPage()
    expect(screen.getByText('Wednesday, May 20, 2026')).toBeInTheDocument()
    expect(screen.getByText('Foundations of Early Intervention')).toBeInTheDocument()
    expect(
      screen.getByText('Introduction to Psychology: Carl Jung and Psychoanalytics'),
    ).toBeInTheDocument()
    expect(screen.getByText('Unit 6 Quiz: Reviewing Key Concepts')).toBeInTheDocument()
    // The mini calendar's own month caption, which reflects whatever
    // `dateIso` it receives.
    expect(screen.getByText('May 2026')).toBeInTheDocument()
  })

  // MiniCalendar's own suite covers whether it dots whatever `eventDates`
  // it's given; this test instead covers whether the page actually hands it
  // `view.eventDates` rather than, say, an empty array — a wiring mistake
  // MiniCalendar's own tests can't catch, since they never touch this page.
  it('dots the mini calendar with getPlanner’s own eventDates, not an empty prop', async () => {
    await renderPage()
    expect(screen.getByText('21')).toHaveAttribute('data-has-event', 'true')
    expect(screen.getByText('22')).toHaveAttribute('data-has-event', 'true')
  })

  it('switches to the week grid on ?view=week, carrying the next day’s events into view', async () => {
    await renderPage({ view: 'week' })
    expect(
      screen.getByText('Week of Monday, May 18, 2026 – Friday, May 22, 2026'),
    ).toBeInTheDocument()
    // Only reachable through the week grid — Thursday's own event, absent
    // from the default day view above.
    expect(screen.getByText('Cognitive Behavioral Therapy')).toBeInTheDocument()
  })

  it('narrows the day to one kind on ?kind=lab, leaving the other two events off screen', async () => {
    await renderPage({ kind: 'lab' })
    expect(
      screen.getByText('Introduction to Psychology: Carl Jung and Psychoanalytics'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Foundations of Early Intervention')).toBeNull()
    expect(screen.queryByText('Unit 6 Quiz: Reviewing Key Concepts')).toBeNull()
    expect(screen.getByRole('link', { name: 'Labs' })).toHaveAttribute('aria-current', 'true')
  })

  it('moves the day view to ?date= without losing the filter that was already active', async () => {
    await renderPage({ date: '2026-05-21', kind: 'lecture' })
    expect(screen.getByRole('link', { name: 'Week' })).toHaveAttribute(
      'href',
      expect.stringContaining('date=2026-05-21'),
    )
    expect(screen.getByText('Cognitive Behavioral Therapy')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Lectures' })).toHaveAttribute('aria-current', 'true')
  })

  it('marks the current view on the Day/Week toggle, not both and not neither', async () => {
    await renderPage()
    expect(screen.getByRole('link', { name: 'Day' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Week' })).not.toHaveAttribute('aria-current')
  })

  // The default-view case above alone can't tell "reads view.view" apart
  // from "always marks Day active, since that's the default" — both give
  // the same answer until the view actually switches. Checking `?view=week`
  // too is what tells them apart.
  it('moves the toggle’s own aria-current when the view actually switches', async () => {
    await renderPage({ view: 'week' })
    expect(screen.getByRole('link', { name: 'Week' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Day' })).not.toHaveAttribute('aria-current')
  })

  // The toggle sits outside PlannerFilters — its own href-building code, so
  // PlannerFilters' own href tests say nothing about it. Dropping `date`
  // or `kind` here causes the same real bug a chip that drops either one
  // causes: switching view would silently jump back to today, or clear
  // whatever filter was active.
  it('carries the viewed date and the active filter on the toggle links, not only on the filter chips', async () => {
    await renderPage({ date: '2026-05-21', kind: 'lab' })
    expect(screen.getByRole('link', { name: 'Week' })).toHaveAttribute(
      'href',
      '/planner?view=week&date=2026-05-21&kind=lab',
    )
  })

  // Last, because it moves the institution.
  it('opens on the day it is where the institution is', async () => {
    await getDb().update(organizations).set({ timeZone: 'Pacific/Kiritimati' })
    await renderPage()
    expect(screen.getByRole('link', { name: 'Week' })).toHaveAttribute(
      'href',
      expect.stringContaining('date=2026-05-21'),
    )
  })
})
