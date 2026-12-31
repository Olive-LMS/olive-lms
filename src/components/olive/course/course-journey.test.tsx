import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { CourseJourney } from './course-journey'
import type { JourneyUnit } from '@/server/queries/course-detail'

// PSY101's real eight units and derived states for REFERENCE_NOW, taken
// straight from `getCourseDetail` — unit 6 is the one the learner is
// partway through, unit 8 (the final exam) sits behind it, still locked.
const units: readonly JourneyUnit[] = [
  {
    id: 'unit_psy101_1',
    ordinal: 1,
    title: 'The History and Methods of Psychology',
    state: 'done',
    detail: null,
    lessons: [],
  },
  {
    id: 'unit_psy101_2',
    ordinal: 2,
    title: 'Neuroscience',
    state: 'done',
    detail: null,
    lessons: [],
  },
  {
    id: 'unit_psy101_3',
    ordinal: 3,
    title: 'Sensation and Perception',
    state: 'done',
    detail: null,
    lessons: [],
  },
  {
    id: 'unit_psy101_4',
    ordinal: 4,
    title: 'Learning and Memory',
    state: 'done',
    detail: null,
    lessons: [],
  },
  {
    id: 'unit_psy101_5',
    ordinal: 5,
    title: 'Development',
    state: 'done',
    detail: null,
    lessons: [],
  },
  {
    id: 'unit_psy101_6',
    ordinal: 6,
    title: 'Early intervention in Psychotherapy',
    state: 'current',
    detail: {
      label: 'Introduction to Psychology',
      description: 'Carl Jung and Psychoanalytics',
      badge: 'Practice',
      href: '/courses/crs_psy101/units/unit_psy101_6/lessons/lsn_psy101_6_2',
    },
    lessons: [
      {
        id: 'lsn_psy101_6_1',
        title: 'Foundations of Early Intervention',
        kind: 'reading',
        href: '/courses/crs_psy101/units/unit_psy101_6/lessons/lsn_psy101_6_1',
        completed: true,
      },
      {
        id: 'lsn_psy101_6_2',
        title: 'Introduction to Psychology',
        kind: 'practice',
        href: '/courses/crs_psy101/units/unit_psy101_6/lessons/lsn_psy101_6_2',
        completed: false,
      },
    ],
  },
  {
    id: 'unit_psy101_7',
    ordinal: 7,
    title: 'Therapeutic Approaches and Outcomes',
    state: 'available',
    detail: null,
    lessons: [],
  },
  {
    id: 'unit_psy101_8',
    ordinal: 8,
    title: 'Final Exam',
    state: 'locked',
    detail: null,
    lessons: [],
  },
]

/**
 * The 44px circle at the start of a unit's row. It is `aria-hidden`, so there
 * is no role or name to query it by — but it is the row's own first
 * aria-hidden span, and the only other one inside a row is the `current`
 * node's progress dot, nested inside it. `querySelector` returns the outer
 * one, which is the node.
 */
function nodeFor(ordinal: number): Element {
  const row = screen.getByRole('listitem', { name: new RegExp(`^Unit ${ordinal},`) })
  const node = row.querySelector('span[aria-hidden="true"]')
  if (!node) throw new Error(`unit ${ordinal}'s row renders no node`)
  return node
}

/**
 * `NODE_STYLE`'s four entries, restated. Only "In progress" is pinned by the
 * pill beside the unit title, not the node itself, so swapping `done` and
 * `available` in the component would pass the rest of the suite while every
 * finished unit rendered as a hollow circle and every unfinished one as a
 * filled check. `course-list-row.tsx` closes the same gap for its own unit
 * badges; this closes it for the journey's own node.
 *
 * Two of these deviate from the design's literal `var(--olive)` for contrast
 * reasons the component's own comment records, which is the other reason to
 * name them here: a well-meaning revert to the brand token would restore a
 * 2.50:1 fill, and that should have to break something.
 */
const NODE_FILL = {
  done: ['border-primary', 'bg-primary', 'text-primary-foreground'],
  current: ['border-pill-yellow', 'bg-pill-yellow', 'text-pill-yellow-foreground'],
  available: ['border-olive-mint', 'bg-card', 'text-primary-strong'],
  locked: ['border-border', 'bg-card', 'text-muted-foreground-subtle'],
} as const

describe('CourseJourney', () => {
  it('climbs, so unit one sits at the bottom', () => {
    render(<CourseJourney units={units} courseId="crs_psy101" />)
    const steps = screen.getAllByRole('listitem')
    expect(steps[0]).toHaveTextContent('Final Exam')
    expect(steps[steps.length - 1]).toHaveTextContent('The History and Methods of Psychology')
  })

  it('names each step with its state, so the node colour is never the only signal', () => {
    render(<CourseJourney units={units} courseId="crs_psy101" />)
    expect(screen.getByRole('listitem', { name: /unit 6.*in progress/i })).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: /unit 8.*locked/i })).toBeInTheDocument()
  })

  it('inserts the detail card beneath the current unit only', () => {
    render(<CourseJourney units={units} courseId="crs_psy101" />)
    const cards = screen.getAllByTestId('unit-detail')
    expect(cards).toHaveLength(1)
    expect(within(cards[0]!).getByRole('link', { name: /start/i })).toHaveAttribute(
      'href',
      '/courses/crs_psy101/units/unit_psy101_6/lessons/lsn_psy101_6_2',
    )
  })

  it('caps the track with the start flag and the summit', () => {
    render(<CourseJourney units={units} courseId="crs_psy101" />)
    expect(screen.getByText('Course complete')).toBeInTheDocument()
    expect(screen.getByText('Course start')).toBeInTheDocument()
  })

  it('hides the decorative track from assistive technology', () => {
    const { container } = render(<CourseJourney units={units} courseId="crs_psy101" />)
    expect(container.querySelector('[data-track]')).toHaveAttribute('aria-hidden', 'true')
  })

  /**
   * `course-list-row.tsx` already carries the finding this pairing rests on:
   * `--accent-yellow-2` as bare text measures 1.66:1 and fails AA, so an
   * in-progress state is only ever shown on the design's own contrast-audited
   * `pill-yellow` pair, never as coloured text. This pins the journey screen
   * to the same rule rather than letting it invent a fresh yellow of its own.
   */
  it('carries the in-progress pill on the same contrast-audited pair as the course list', () => {
    render(<CourseJourney units={units} courseId="crs_psy101" />)
    const pill = within(screen.getByRole('listitem', { name: /unit 6/i })).getByText('In progress')
    expect(pill).toHaveClass('bg-pill-yellow')
    expect(pill).toHaveClass('text-pill-yellow-foreground')
  })

  it('fills each unit’s node from that unit’s own state', () => {
    render(<CourseJourney units={units} courseId="crs_psy101" />)
    // One unit per state, taken from the real PSY101 sequence above: 5 done,
    // 6 current, 7 available, 8 locked.
    const byState = { done: 5, current: 6, available: 7, locked: 8 } as const
    for (const [state, ordinal] of Object.entries(byState)) {
      const node = nodeFor(ordinal)
      for (const className of NODE_FILL[state as keyof typeof NODE_FILL]) {
        expect(node.getAttribute('class') ?? '', `unit ${ordinal} (${state})`).toContain(className)
      }
    }
  })

  it('gives no two states the same node', () => {
    // The per-state assertion above would still pass if two entries of
    // NODE_STYLE were made identical *and* this file's copy was updated to
    // match. A state that cannot be told from another by looking is the thing
    // the node exists to prevent, so it is asserted separately from the
    // values.
    render(<CourseJourney units={units} courseId="crs_psy101" />)
    const fills = [5, 6, 7, 8].map((ordinal) => nodeFor(ordinal).getAttribute('class'))
    expect(new Set(fills).size).toBe(4)
  })

  it('links every lesson of an open unit, finished ones too', () => {
    render(<CourseJourney units={units} courseId="crs_psy101" />)
    const row = screen.getByRole('listitem', { name: /^Unit 6,/ })
    expect(within(row).getByText('2 lessons')).toBeInTheDocument()
    const done = within(row).getByText('Foundations of Early Intervention', { exact: false })
    expect(done).toHaveAttribute('href', expect.stringMatching(/lsn_psy101_6_1$/))
    expect(done).toHaveTextContent('completed')
  })
})
