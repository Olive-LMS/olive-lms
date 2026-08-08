import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { CourseJourney } from './course-journey'
import type { JourneyUnit } from '@/server/queries/course-detail'

// PSY101's real eight units and derived states for REFERENCE_NOW, taken
// straight from `getCourseDetail` — unit 6 is the one the learner is
// partway through, unit 8 (the final exam) sits behind it, still locked.
const units: readonly JourneyUnit[] = [
  { id: 'unit_psy101_1', ordinal: 1, title: 'The History and Methods of Psychology', state: 'done', detail: null },
  { id: 'unit_psy101_2', ordinal: 2, title: 'Neuroscience', state: 'done', detail: null },
  { id: 'unit_psy101_3', ordinal: 3, title: 'Sensation and Perception', state: 'done', detail: null },
  { id: 'unit_psy101_4', ordinal: 4, title: 'Learning and Memory', state: 'done', detail: null },
  { id: 'unit_psy101_5', ordinal: 5, title: 'Development', state: 'done', detail: null },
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
  },
  {
    id: 'unit_psy101_7',
    ordinal: 7,
    title: 'Therapeutic Approaches and Outcomes',
    state: 'available',
    detail: null,
  },
  { id: 'unit_psy101_8', ordinal: 8, title: 'Final Exam', state: 'locked', detail: null },
]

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
})
