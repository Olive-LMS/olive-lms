import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ContinueStrip } from './continue-strip'
import type { ContinueView } from '@/server/queries/dashboard'

const lesson: ContinueView = {
  href: '/courses/crs_psy101/units/unit_psy101_6/lessons/lsn_psy101_6_2',
  courseName: 'Psychology 101',
  lessonTitle: 'Introduction to Psychology',
  lessonLabel: 'Lesson 2 · 1 hr 18 mins',
  progress: 35,
}

describe('ContinueStrip', () => {
  it('renders the course name, lesson title and percentage', () => {
    render(<ContinueStrip lesson={lesson} />)
    expect(screen.getByText(lesson.courseName)).toBeInTheDocument()
    expect(screen.getByText(lesson.lessonTitle)).toBeInTheDocument()
    expect(screen.getByText('35%')).toBeInTheDocument()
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
