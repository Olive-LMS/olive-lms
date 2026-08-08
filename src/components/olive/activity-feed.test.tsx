import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ActivityFeed } from './activity-feed'
import type { ActivityRowView } from '@/server/queries/dashboard'

const items: ActivityRowView[] = [
  {
    id: 'act_donna_overdue_1',
    body: 'OVERDUE - SOC101 - Peer-Graded Assignment',
    agoLabel: '2H AGO',
    kind: 'overdue',
    href: '/notifications',
  },
  {
    id: 'act_donna_feedback_1',
    body: 'You received a response to your submitted assignment',
    agoLabel: '1D AGO',
    kind: 'feedback',
    href: '/notifications',
  },
  {
    id: 'act_donna_cohort_1',
    body: "85% of your class-mates have completed this week's assignments on time",
    agoLabel: '3D AGO',
    kind: 'cohort',
    href: '/notifications',
  },
]

describe('ActivityFeed', () => {
  it('renders every row at full strength', () => {
    render(<ActivityFeed items={items} />)
    for (const row of screen.getAllByRole('listitem')) {
      expect(row.className).not.toMatch(/opacity-/)
      expect(row.querySelector('[class*="opacity-"]')).toBeNull()
    }
  })

  it('puts the fade below the last row, where no text can be inside it', () => {
    const { container } = render(<ActivityFeed items={items} />)
    const fade = container.querySelector('[data-fade]')
    expect(fade).not.toBeNull()
    expect(fade).toHaveAttribute('aria-hidden', 'true')
    expect(fade!.textContent).toBe('')
  })

  it('links each row to its destination', () => {
    render(<ActivityFeed items={items} />)
    expect(screen.getByRole('link', { name: /overdue/i })).toHaveAttribute('href', '/notifications')
  })
})
