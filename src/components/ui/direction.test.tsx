import { describe, expect, it } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen } from '@/test/render'
import { Calendar } from './calendar'
import { DirectionProvider } from './direction'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs'

const weeks = (
  <Tabs defaultValue="one">
    <TabsList aria-label="Weeks">
      <TabsTrigger value="one">One</TabsTrigger>
      <TabsTrigger value="two">Two</TabsTrigger>
      <TabsTrigger value="three">Three</TabsTrigger>
    </TabsList>
    <TabsContent value="one">First</TabsContent>
    <TabsContent value="two">Second</TabsContent>
    <TabsContent value="three">Third</TabsContent>
  </Tabs>
)

describe('DirectionProvider', () => {
  it.each([
    ['ltr', '{ArrowRight}'],
    ['rtl', '{ArrowLeft}'],
  ] as const)('%s: %s goes on to the next tab', async (dir, key) => {
    const user = userEvent.setup()
    render(<DirectionProvider dir={dir}>{weeks}</DirectionProvider>)
    await user.click(screen.getByRole('tab', { name: 'One' }))
    await user.keyboard(key)
    expect(screen.getByRole('tab', { name: 'Two' })).toHaveFocus()
  })

  it.each(['ltr', 'rtl'] as const)('lays a calendar out %s', (dir) => {
    const { container } = render(
      <DirectionProvider dir={dir}>
        <Calendar month={new Date(Date.UTC(2026, 4, 1))} />
      </DirectionProvider>,
    )
    expect(container.firstElementChild).toHaveAttribute('dir', dir)
  })
})
