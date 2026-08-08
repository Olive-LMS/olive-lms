import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Icon, type IconName } from '@/components/olive/icon'
import { LessonProgressStepper } from './lesson-progress-stepper'
import type { StepperStep } from '@/server/queries/lesson'

// PSY101 unit 6's real three lessons, with `lsn_psy101_6_2` as the lesson
// being viewed — reading, practice, quiz, the exact sequence that exercises
// all three of the stepper's non-video icons at once (see `getLesson`'s own
// pinned test for the same three lessons and statuses).
const steps: readonly StepperStep[] = [
  {
    id: 'lsn_psy101_6_1',
    label: 'Foundations of Early Intervention',
    kind: 'reading',
    status: 'complete',
  },
  {
    id: 'lsn_psy101_6_2',
    label: 'Introduction to Psychology',
    kind: 'practice',
    status: 'current',
  },
  {
    id: 'lsn_psy101_6_3',
    label: 'Reviewing Key Concepts',
    kind: 'quiz',
    status: 'upcoming',
  },
]

/**
 * A lucide icon's rendered markup carries no name of its own to query by, so
 * "the mapped icon" is checked by rendering the expected icon standalone
 * with the same props the stepper uses and comparing markup, rather than by
 * guessing at a distinguishing class. `id` attributes are stripped first —
 * defensively, in case a future icon in the set ever generates one — so a
 * coincidental id collision or divergence can never produce a false result
 * either way.
 */
function svgFingerprint(svg: Element | null): string {
  return (svg?.outerHTML ?? '').replace(/\sid="[^"]*"/g, '')
}

describe('LessonProgressStepper', () => {
  it('renders one step per entry with the mapped icon', () => {
    render(<LessonProgressStepper steps={steps} remainingSeconds={5382} />)
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(3)

    const expected: readonly [string, IconName][] = [
      ['Foundations of Early Intervention, complete', 'book'],
      ['Introduction to Psychology, current', 'puzzle'],
      ['Reviewing Key Concepts, upcoming', 'edit'],
    ]

    for (const [name, iconName] of expected) {
      const li = screen.getByRole('listitem', { name })
      const reference = render(<Icon name={iconName} size={16} aria-hidden />)
      expect(svgFingerprint(li.querySelector('svg'))).toBe(
        svgFingerprint(reference.container.querySelector('svg')),
      )
      reference.unmount()
    }
  })

  it('marks only the current step aria-current="step"', () => {
    render(<LessonProgressStepper steps={steps} remainingSeconds={5382} />)
    expect(
      screen.getByRole('listitem', { name: 'Introduction to Psychology, current' }),
    ).toHaveAttribute('aria-current', 'step')
    expect(
      screen.getByRole('listitem', { name: 'Foundations of Early Intervention, complete' }),
    ).not.toHaveAttribute('aria-current')
    expect(
      screen.getByRole('listitem', { name: 'Reviewing Key Concepts, upcoming' }),
    ).not.toHaveAttribute('aria-current')
  })

  it('names each step "label, status" with the status spelled exactly as the type does', () => {
    render(<LessonProgressStepper steps={steps} remainingSeconds={5382} />)
    // Not "in progress" or "locked" — the literal union member.
    expect(
      screen.getByRole('listitem', { name: 'Reviewing Key Concepts, upcoming' }),
    ).toBeInTheDocument()
  })

  it('reads the remaining time as prose built from formatDurationLabel', () => {
    render(<LessonProgressStepper steps={steps} remainingSeconds={5382} />)
    expect(screen.getByText('1 hr 30 mins left until the end')).toBeInTheDocument()
  })

  it('hides the connecting rails from assistive technology', () => {
    const { container } = render(<LessonProgressStepper steps={steps} remainingSeconds={5382} />)
    // One rail per step, not one per gap: the leading rail is the approach
    // into step one, so three steps carry three rails.
    const rails = container.querySelectorAll('li[aria-hidden="true"]')
    expect(rails).toHaveLength(3)
    for (const rail of rails) {
      expect(rail).toHaveAttribute('aria-hidden', 'true')
    }
  })
})
