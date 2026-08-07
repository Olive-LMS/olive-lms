import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from './accordion'

const Example = () => (
  <Accordion type="single" collapsible>
    <AccordionItem value="week-1">
      <AccordionTrigger>Week 1</AccordionTrigger>
      <AccordionContent>Assignment 1</AccordionContent>
    </AccordionItem>
  </Accordion>
)

describe('Accordion', () => {
  it('starts collapsed and reports that state', () => {
    render(<Example />)
    expect(screen.getByRole('button', { name: 'Week 1' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('reveals its content when opened', async () => {
    const user = userEvent.setup()
    render(<Example />)
    await user.click(screen.getByRole('button', { name: 'Week 1' }))
    expect(screen.getByRole('button', { name: 'Week 1' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Assignment 1')).toBeVisible()
  })
})
