import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NotificationsEmpty } from './notifications-empty'

describe('NotificationsEmpty', () => {
  it('says the learner is caught up', () => {
    render(<NotificationsEmpty />)
    expect(screen.getByText("You're all caught up!")).toBeInTheDocument()
  })

  it('offers no control, because there is no other state to return to', () => {
    // The source design's "Show recent" button toggles a fake empty flag.
    render(<NotificationsEmpty />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
