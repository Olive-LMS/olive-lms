import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CourseListRow } from './course-list-row'
import type { CourseListCourse } from '@/server/queries/course-list'

const course: CourseListCourse = {
  id: 'crs_psy101',
  code: 'PSY101',
  name: 'Psychology 101',
  tagline: 'The Mind, Behavior, and Modern Science',
  progress: 70,
  href: '/courses/crs_psy101',
  units: [
    {
      id: 'unit_psy101_1',
      ordinal: 1,
      title: 'The History and Methods of Psychology',
      state: 'done',
    },
    { id: 'unit_psy101_2', ordinal: 2, title: 'Neuroscience', state: 'current' },
    { id: 'unit_psy101_3', ordinal: 3, title: 'Sensation and Perception', state: 'available' },
    { id: 'unit_psy101_4', ordinal: 4, title: 'Learning and Memory', state: 'locked' },
  ],
}

/**
 * Renders the row and opens it. A unit's state lives inside
 * `AccordionContent`, which Radix unmounts entirely while collapsed — the
 * same as every other `Accordion` in this codebase (see
 * `accordion.test.tsx`'s own "reveals its content when opened") — so a check
 * against a unit's markup has to open the row first. Skipping the click
 * would not fail loudly: `container.querySelector(...)` and
 * `screen.getByText(...)` would just find nothing to be wrong with, since
 * there would be nothing there at all, regardless of what the badge's own
 * classes actually say.
 */
async function renderOpen() {
  render(<CourseListRow course={course} />)
  await userEvent.click(screen.getByRole('button', { name: /psychology 101/i }))
}

/**
 * The row for a given unit, found by its title. `done` and `available` both
 * render the identical grey `Badge`, differing only by label text — so
 * `screen.getByText('Complete')` alone finds *a* pill somewhere on the page,
 * not necessarily the one the `done` unit actually produced. Scoping to the
 * unit's own row binds the assertion to the unit whose state is under test,
 * not merely to whichever element happens to contain the expected string.
 */
function unitRow(title: string) {
  const row = screen.getByText(title).closest('li')
  if (!row) throw new Error(`no <li> row found for a unit titled "${title}"`)
  return within(row)
}

describe('CourseListRow', () => {
  it('never renders state as bare yellow text', async () => {
    const { container } = render(<CourseListRow course={course} />)
    await userEvent.click(screen.getByRole('button', { name: /psychology 101/i }))
    expect(container.querySelector('[class*="text-accent-yellow"]')).toBeNull()
  })

  it('carries the in-progress state on a pill whose pair is contrast-audited', async () => {
    await renderOpen()
    const badge = unitRow('Neuroscience').getByText('In progress')
    expect(badge).toHaveClass('bg-pill-yellow')
    expect(badge).toHaveClass('text-pill-yellow-foreground')
  })

  it('expands to reveal the units', async () => {
    render(<CourseListRow course={course} />)
    const trigger = screen.getByRole('button', { name: /psychology 101/i })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Neuroscience')).toBeVisible()
  })

  it('gives the go-to-course link a name that names the course', () => {
    render(<CourseListRow course={course} />)
    expect(screen.getByRole('link', { name: 'Open Psychology 101' })).toHaveAttribute(
      'href',
      '/courses/crs_psy101',
    )
  })

  it('never nests the go-to-course link inside the accordion trigger', () => {
    render(<CourseListRow course={course} />)
    const trigger = screen.getByRole('button', { name: /psychology 101/i })
    const link = screen.getByRole('link', { name: 'Open Psychology 101' })
    expect(trigger.contains(link)).toBe(false)
  })

  it('renders a done unit as a grey pill labelled Complete', async () => {
    await renderOpen()
    const badge = unitRow('The History and Methods of Psychology').getByText('Complete')
    expect(badge).toHaveClass('bg-pill-grey')
    expect(badge).toHaveClass('text-pill-grey-foreground')
  })

  it('renders an available unit as a grey pill labelled Available', async () => {
    await renderOpen()
    const badge = unitRow('Sensation and Perception').getByText('Available')
    expect(badge).toHaveClass('bg-pill-grey')
    expect(badge).toHaveClass('text-pill-grey-foreground')
  })

  it('renders a locked unit as muted text with a lock icon, never a pill', async () => {
    await renderOpen()
    const locked = unitRow('Learning and Memory').getByText('Locked')
    expect(locked).toHaveClass('text-muted-foreground-subtle')
    expect(locked.closest('[data-slot="badge"]')).toBeNull()
    expect(locked.querySelector('svg')).not.toBeNull()
  })
})
