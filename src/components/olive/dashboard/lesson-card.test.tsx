import { describe, it, expect } from 'vitest'
import { render, screen } from '@/test/render'
import { Icon } from '@/components/olive/icon'
import { LESSON_KIND_ICON } from '@/components/olive/lesson-kind-icon'
import { LessonCard } from './lesson-card'
import type { DashboardLesson } from '@/server/queries/dashboard'

const lesson: DashboardLesson = {
  id: 'lsn_test_1',
  href: '/courses/crs_psy101/units/unit_psy101_6/lessons/lsn_test_1',
  ordinal: 2,
  title: 'Introduction to Psychology',
  startsAt: '2026-05-18T19:00:00.000Z',
  durationSeconds: 2400,
  status: 'available',
  progress: 0,
  kind: 'video',
}

describe('LessonCard', () => {
  it('links to the lesson', () => {
    render(<LessonCard lesson={lesson} />)
    expect(screen.getByRole('link')).toHaveAttribute('href', lesson.href)
  })

  it('says when the lesson is and how long it takes', () => {
    render(<LessonCard lesson={lesson} />)
    expect(screen.getByText('May 18, 7:00 PM')).toBeInTheDocument()
    expect(screen.getByText('40 min')).toBeInTheDocument()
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

  it('draws each kind the glyph the lesson screen draws for it', () => {
    // The card and the lesson screen's stepper share a single map
    // (`LESSON_KIND_ICON`) rather than each keeping its own: a second,
    // independently maintained map here could assign `reading` or `quiz` a
    // different glyph than the stepper's `book`/`edit`, with neither file's
    // own tests able to see the mismatch, showing a learner one glyph for a
    // kind on the dashboard and a different one on the screen it linked to.
    // This asserts the card actually goes through the shared map, since a component
    // that quietly reintroduced its own would still render *an* icon and pass
    // every other test here. A lucide icon carries no name in its markup, so
    // the check renders the mapped icon standalone with the card's own props
    // and compares — the same technique lesson-progress-stepper.test.tsx uses
    // from the other side.
    for (const kind of ['video', 'reading', 'practice', 'quiz'] as const) {
      const card = render(<LessonCard lesson={{ ...lesson, kind }} />)
      // The kind's glyph is the one inside the coloured disc. The card draws
      // three other icons — a status marker, a flag, a clock — so a query for
      // the first `svg` on the card would compare the wrong one.
      const disc = card.container.querySelector('[class~="grid"][class~="rounded-full"] svg')
      const reference = render(<Icon name={LESSON_KIND_ICON[kind]} size={12} aria-hidden />)
      expect(disc?.outerHTML, kind).toBe(reference.container.querySelector('svg')?.outerHTML)
      card.unmount()
      reference.unmount()
    }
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
