import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from './sheet'

describe('Sheet', () => {
  it('opens as a dialog with an accessible name', async () => {
    const user = userEvent.setup()
    render(
      <Sheet>
        <SheetTrigger>Filters</SheetTrigger>
        <SheetContent>
          <SheetTitle>Filters</SheetTitle>
        </SheetContent>
      </Sheet>,
    )
    await user.click(screen.getByRole('button', { name: 'Filters' }))
    expect(await screen.findByRole('dialog', { name: 'Filters' })).toBeInTheDocument()
  })

  it('surfaces on the card token with the large shadow', async () => {
    const user = userEvent.setup()
    render(
      <Sheet>
        <SheetTrigger>Filters</SheetTrigger>
        <SheetContent data-testid="c">
          <SheetTitle>Filters</SheetTitle>
        </SheetContent>
      </Sheet>,
    )
    await user.click(screen.getByRole('button', { name: 'Filters' }))
    expect(await screen.findByTestId('c')).toHaveClass('bg-card', 'shadow-card-lg')
  })
})
