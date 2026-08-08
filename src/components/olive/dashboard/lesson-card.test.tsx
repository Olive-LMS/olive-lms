import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LessonCard } from './lesson-card'
import type { DashboardLesson } from '@/server/queries/dashboard'

const lesson: DashboardLesson = {
  id: 'lsn_test_1',
  href: '/courses/crs_psy101/units/unit_psy101_6/lessons/lsn_test_1',
  ordinal: 2,
  title: 'Introduction to Psychology',
  scheduledLabel: '7pm, 18 May',
  durationLabel: '40 min',
  status: 'available',
  progress: 0,
  kind: 'video',
}

describe('LessonCard', () => {
  it('links to the lesson', () => {
    render(<LessonCard lesson={lesson} />)
    expect(screen.getByRole('link')).toHaveAttribute('href', lesson.href)
  })

  it('sizes the progress rail to the derived percentage', () => {
    render(<LessonCard lesson={{ ...lesson, progress: 35, status: 'in-progress' }} />)
    const rail = screen.getByRole('progressbar', { name: /35% complete/i })
    expect(rail).toHaveAttribute('aria-valuenow', '35')
  })

  it('renders no rail for a lesson with no progress', () => {
    render(<LessonCard lesson={lesson} />)
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it('names the card with the lesson number, title and status', () => {
    render(<LessonCard lesson={{ ...lesson, status: 'in-progress', progress: 35 }} />)
    expect(
      screen.getByRole('link', { name: /Lesson 2.*Introduction to Psychology.*In progress/i }),
    ).toBeInTheDocument()
  })

  it('recedes with surface rather than transparency', () => {
    // Same guard as activity-feed.test.tsx's "renders every row at full
    // strength": walk the whole rendered tree from the container root down
    // (root included) rather than scoping to the card's own top-level
    // element, and read the class via `getAttribute('class')` rather than
    // `.className` — for an SVG element (the lesson-kind icon here)
    // `.className` is an `SVGAnimatedString`, whose `.toString()` yields the
    // literal text "[object SVGAnimatedString]", not the class list, so it
    // would silently never match `opacity-` on an icon regardless of what
    // class is actually on it. `getAttribute('class')` reads the real
    // attribute string for both SVG and HTML elements alike.
    const { container } = render(<LessonCard lesson={lesson} variant="receded" />)
    expect(container.firstElementChild).toHaveClass('bg-muted')
    const everyElement = [container, ...Array.from(container.querySelectorAll('*'))]
    for (const el of everyElement) {
      expect(el.getAttribute('class') ?? '').not.toMatch(/(?:^|[\s:])opacity-/)
    }
  })
})
