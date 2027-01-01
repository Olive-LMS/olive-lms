import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { THEME_KEY, THEME_SCRIPT } from './theme'
import { ThemeToggle } from './theme-toggle'

const html = document.documentElement

/** Runs the script as the browser does, from its text. */
const applyStoredTheme = () => new Function(THEME_SCRIPT)()

afterEach(() => {
  vi.restoreAllMocks()
  html.classList.remove('dark')
  localStorage.clear()
})

describe('ThemeToggle', () => {
  it('switches the theme both ways and stores each choice', async () => {
    const user = userEvent.setup()
    render(<ThemeToggle />)
    const toggle = screen.getByRole('button', { name: 'Dark mode', pressed: false })

    await user.click(toggle)
    expect(html).toHaveClass('dark')
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')

    await user.click(toggle)
    expect(html).not.toHaveClass('dark')
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(localStorage.getItem(THEME_KEY)).toBe('light')
  })

  it('shows a page that is already dark as pressed', () => {
    html.classList.add('dark')
    render(<ThemeToggle />)
    expect(screen.getByRole('button', { name: 'Dark mode' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('keeps every toggle on the page in step', async () => {
    render(
      <>
        <ThemeToggle placement="rail" />
        <ThemeToggle placement="bar" />
      </>,
    )
    const [rail, bar] = screen.getAllByRole('button', { name: 'Dark mode' })
    await userEvent.click(rail!)
    expect(bar).toHaveAttribute('aria-pressed', 'true')
  })

  it('still switches when storage cannot be written', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    render(<ThemeToggle />)
    await userEvent.click(screen.getByRole('button', { name: 'Dark mode' }))
    expect(html).toHaveClass('dark')
  })
})

describe('THEME_SCRIPT', () => {
  it('turns the page dark when dark was chosen', () => {
    localStorage.setItem(THEME_KEY, 'dark')
    applyStoredTheme()
    expect(html).toHaveClass('dark')
  })

  it('leaves the page light otherwise', () => {
    applyStoredTheme()
    localStorage.setItem(THEME_KEY, 'light')
    applyStoredTheme()
    expect(html).not.toHaveClass('dark')
  })
})
