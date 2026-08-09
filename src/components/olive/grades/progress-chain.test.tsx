import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProgressChain } from './progress-chain'
import type { ChainNode } from '@/server/queries/gradebook'

const nodes: ChainNode[] = [
  { id: 'u1', ordinal: 1, title: 'History', state: 'done' },
  { id: 'u2', ordinal: 2, title: 'Neuroscience', state: 'current' },
  { id: 'u3', ordinal: 3, title: 'Perception', state: 'locked' },
]

describe('ProgressChain', () => {
  it('lists one item per unit, naming each unit and its state', () => {
    render(<ProgressChain nodes={nodes} progressPercent={40} />)
    const items = screen.getAllByRole('listitem')
    expect(items.length).toBe(3)
    expect(items[1]!).toHaveAccessibleName('Unit 2, Neuroscience, In progress')
  })

  it('reads left to right, unlike the journey which climbs', () => {
    render(<ProgressChain nodes={nodes} progressPercent={40} />)
    const items = screen.getAllByRole('listitem')
    expect(within(items[0]!).getByText('1')).toBeInTheDocument()
  })

  it('shows the course progress it was given', () => {
    render(<ProgressChain nodes={nodes} progressPercent={40} />)
    expect(screen.getByText('Course progress: 40%')).toBeInTheDocument()
  })

  it.each([
    ['done', 'bg-primary'],
    ['current', 'bg-pill-yellow'],
    ['available', 'bg-accent'],
    ['locked', 'bg-muted'],
  ] as const)('fills a %s node from an audited pair', (state, expected) => {
    render(
      <ProgressChain nodes={[{ id: 'u', ordinal: 1, title: 'T', state }]} progressPercent={0} />,
    )
    // Scoped to the node's own listitem, not the whole container: a `done`
    // node's leading and trailing connectors are *also* `bg-primary` (a
    // connector is solid when the node it touches is done), so a
    // container-wide query for `.bg-primary` finds a real element and
    // passes even when the node's own fill is completely wrong. Confirmed
    // by mutation — see docs/notes/planner-grades-notifications.md.
    const item = screen.getByRole('listitem')
    expect(item.querySelector(`.${CSS.escape(expected)}`)).not.toBeNull()
  })

  it('never reaches for --olive behind a numeral or a check', () => {
    // #51B688 is 2.50:1 with white and 2.22:1 on --olive-pale, which is what
    // the design specifies for both the done fill and the default numeral.
    const { container } = render(<ProgressChain nodes={nodes} progressPercent={40} />)
    expect(container.innerHTML).not.toMatch(/\bbg-olive\b|\btext-olive\b/)
  })

  it('draws a connector solid behind a done unit and dashed ahead of an unfinished one', () => {
    const { container } = render(<ProgressChain nodes={nodes} progressPercent={40} />)
    // Four connectors for three nodes: into the first node, between each
    // pair, and out of the last one. The first two are solid — the chain
    // starts done and reaches all the way into the current unit — and the
    // last two are dashed, since nothing past `current` is done yet.
    const connectors = container.querySelectorAll('li[aria-hidden="true"]')
    expect(connectors).toHaveLength(4)
    expect(connectors[0]).toHaveClass('bg-primary')
    expect(connectors[1]).toHaveClass('bg-primary')
    expect(connectors[2]).toHaveClass('border-dashed')
    expect(connectors[3]).toHaveClass('border-dashed')
  })
})
