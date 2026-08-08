import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs'

const Example = () => (
  <Tabs defaultValue="overview">
    <TabsList>
      <TabsTrigger value="overview">Overview</TabsTrigger>
      <TabsTrigger value="notes">Notes</TabsTrigger>
    </TabsList>
    <TabsContent value="overview">Overview panel</TabsContent>
    <TabsContent value="notes">Notes panel</TabsContent>
  </Tabs>
)

describe('Tabs', () => {
  it('exposes a tablist with a selected tab', () => {
    render(<Example />)
    expect(screen.getByRole('tablist')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
  })

  it('switches panels on selection', async () => {
    const user = userEvent.setup()
    render(<Example />)
    await user.click(screen.getByRole('tab', { name: 'Notes' }))
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Notes panel')
  })

  it('renders the segmented pill treatment', () => {
    render(<Example />)
    expect(screen.getByRole('tablist')).toHaveClass('rounded-full', 'bg-muted')
  })

  it('lifts the selected tab onto a card surface', () => {
    render(<Example />)
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveClass('data-[state=active]:bg-card')
  })
})
