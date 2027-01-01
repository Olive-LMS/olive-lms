import { describe, it, expect } from 'vitest'
import { render, screen } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { ContinueStrip } from './continue-strip'
import type { ContinueView } from '@/server/queries/dashboard'

const lesson: ContinueView = {
  href: '/courses/crs_psy101/units/unit_psy101_6/lessons/lsn_psy101_6_2',
  courseName: 'Psychology 101',
  lessonTitle: 'Introduction to Psychology',
  ordinal: 2,
  durationSeconds: 4680,
  progress: 35,
}

describe('ContinueStrip', () => {
  it('renders the course name, lesson title and percentage', () => {
    render(<ContinueStrip lesson={lesson} />)
    expect(screen.getByText(lesson.courseName)).toBeInTheDocument()
    expect(screen.getByText(lesson.lessonTitle)).toBeInTheDocument()
    expect(screen.getByText('Lesson 2 · 1 hr 18 mins')).toBeInTheDocument()
    expect(screen.getByText('35%')).toBeInTheDocument()
  })

  it('names the rail for the quantity it actually carries', () => {
    // `ContinueView.progress` is progress through the one lesson being
    // resumed, so the rail has to say "lesson" — the same name `LessonCard`
    // gives the same number. Reading the accessible name is the only way to
    // catch this: the rail's value, its fill width, and the "35%" text
    // beside it are all correct whatever the name claims the number is.
    render(<ContinueStrip lesson={lesson} />)
    const rail = screen.getByRole('progressbar')
    expect(rail).toHaveAccessibleName('Lesson 35% complete')
    expect(rail).toHaveAttribute('aria-valuenow', '35')
  })

  it('is labelled as a complementary region', () => {
    render(<ContinueStrip lesson={lesson} />)
    expect(screen.getByRole('region', { name: /continue learning/i })).toBeInTheDocument()
  })

  it('the resume control links to the lesson', () => {
    render(<ContinueStrip lesson={lesson} />)
    expect(screen.getByRole('link', { name: /continue/i })).toHaveAttribute('href', lesson.href)
  })

  it('the dismiss button removes it from the document', async () => {
    const user = userEvent.setup()
    render(<ContinueStrip lesson={lesson} />)
    await user.click(screen.getByRole('button', { name: /dismiss/i }))
    expect(screen.queryByRole('region', { name: /continue learning/i })).not.toBeInTheDocument()
  })
})
