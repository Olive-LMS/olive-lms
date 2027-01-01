import { describe, it, expect } from 'vitest'
import { render, screen } from '@/test/render'
import { ActivityFeed } from './activity-feed'
import type { ActivityRowView } from '@/server/queries/dashboard'

const items: ActivityRowView[] = [
  {
    id: 'act_donna_overdue_1',
    body: 'OVERDUE - SOC101 - Peer-Graded Assignment',
    ago: { unit: 'hour', count: 2 },
    kind: 'overdue',
    href: '/notifications',
  },
  {
    id: 'act_donna_feedback_1',
    body: 'You received a response to your submitted assignment',
    ago: { unit: 'yesterday', count: 1 },
    kind: 'feedback',
    href: '/notifications',
  },
  {
    id: 'act_donna_cohort_1',
    body: "85% of your class-mates have completed this week's assignments on time",
    ago: { unit: 'day', count: 3 },
    kind: 'cohort',
    href: '/notifications',
  },
]

describe('ActivityFeed', () => {
  it('renders every row at full strength', () => {
    // Scoped to each row's own subtree, this would miss opacity placed on an
    // ancestor — the <ul>, or the outer wrapping <div> — which fades every
    // row's text just as effectively as fading each row individually, and is
    // arguably the more natural way to reach for "fade the list". So this
    // walks the whole rendered tree from the container root down, including
    // the root itself, rather than scoping to each `listitem`.
    //
    // `getAttribute('class')` rather than `.className`: for an SVG element
    // (the chevron icon here) `.className` is an `SVGAnimatedString`, and
    // `.toString()` on that yields the literal text
    // "[object SVGAnimatedString]", not the class list. `getAttribute('class')`
    // returns the actual attribute string for both SVG and HTML elements
    // alike, so the icon is covered along with everything else.
    const { container } = render(<ActivityFeed items={items} />)
    const everyElement = [container, ...Array.from(container.querySelectorAll('*'))]
    for (const el of everyElement) {
      expect(el.getAttribute('class') ?? '').not.toMatch(/(?:^|[\s:])opacity-/)
    }
  })

  it('puts the fade below the last row, where no text can be inside it', () => {
    const { container } = render(<ActivityFeed items={items} />)
    const fade = container.querySelector('[data-fade]')
    expect(fade).not.toBeNull()
    expect(fade).toHaveAttribute('aria-hidden', 'true')
    expect(fade!.textContent).toBe('')
  })

  it('says how long ago each one was', () => {
    render(<ActivityFeed items={items} />)
    expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      expect.stringContaining('2 hours ago'),
      expect.stringContaining('Yesterday'),
      expect.stringContaining('3 days ago'),
    ])
  })

  it('links each row to its destination', () => {
    render(<ActivityFeed items={items} />)
    expect(screen.getByRole('link', { name: /overdue/i })).toHaveAttribute('href', '/notifications')
  })
})
