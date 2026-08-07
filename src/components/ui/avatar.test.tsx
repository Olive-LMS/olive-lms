import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Avatar, AvatarFallback } from './avatar'

describe('Avatar', () => {
  it('renders initials as its fallback', () => {
    render(
      <Avatar>
        <AvatarFallback>DL</AvatarFallback>
      </Avatar>,
    )
    expect(screen.getByText('DL')).toBeInTheDocument()
  })

  it('defaults to the 36px header size', () => {
    render(
      <Avatar data-testid="a">
        <AvatarFallback>DL</AvatarFallback>
      </Avatar>,
    )
    expect(screen.getByTestId('a')).toHaveClass('size-9')
  })

  it('offers the three sizes the design uses', () => {
    const { rerender } = render(
      <Avatar data-testid="a" size="sm">
        <AvatarFallback>DL</AvatarFallback>
      </Avatar>,
    )
    expect(screen.getByTestId('a')).toHaveClass('size-7')
    rerender(
      <Avatar data-testid="a" size="lg">
        <AvatarFallback>DL</AvatarFallback>
      </Avatar>,
    )
    expect(screen.getByTestId('a')).toHaveClass('size-12')
  })

  it('pairs its gradient fallback with a foreground that clears AA', () => {
    // The fallback fills with the mint-to-olive gradient. White on either end
    // fails (1.63:1 on mint, 2.50:1 on olive), so the initials take
    // --secondary-foreground, which is 10.32:1 on mint.
    render(
      <Avatar>
        <AvatarFallback data-testid="f">DL</AvatarFallback>
      </Avatar>,
    )
    expect(screen.getByTestId('f')).toHaveClass('text-secondary-foreground')
  })
})
