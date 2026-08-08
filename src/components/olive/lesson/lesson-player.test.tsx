import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from '@/components/ui/sonner'
import { LessonPlayer } from './lesson-player'

const props = {
  title: 'Introduction to Psychology',
  courseHref: '/courses/crs_psy101',
  durationSeconds: 4680,
  positionSeconds: 1638,
  completed: false,
}

describe('LessonPlayer', () => {
  it('marks the lesson complete, raises a toast describing what happened, and disables the button', async () => {
    render(
      <>
        <Toaster />
        <LessonPlayer {...props} />
      </>,
    )
    await userEvent.click(screen.getByRole('button', { name: /mark complete/i }))
    expect(await screen.findByText('Lesson marked complete')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /completed/i })).toBeDisabled()
  })

  it('starts already completed when the lesson was already marked done', () => {
    render(<LessonPlayer {...props} completed />)
    expect(screen.getByRole('button', { name: /completed/i })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /^mark complete/i })).toBeNull()
  })

  it('links back to the course', () => {
    render(<LessonPlayer {...props} />)
    expect(screen.getByRole('link', { name: /back to unit/i })).toHaveAttribute(
      'href',
      props.courseHref,
    )
  })

  it('seeds the video stage from the lesson\'s own duration and saved position', () => {
    render(<LessonPlayer {...props} />)
    const slider = screen.getByRole('slider')
    expect(slider).toHaveAttribute('aria-valuemax', String(props.durationSeconds))
    expect(slider).toHaveAttribute('aria-valuenow', String(props.positionSeconds))
  })
})
