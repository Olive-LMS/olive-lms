import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { RichTextField } from './rich-text-field'

const show = async () => {
  render(
    <form aria-label="Work" onSubmit={(event) => event.preventDefault()}>
      <RichTextField label="Your answer" name="body" />
      <button>Send</button>
    </form>,
  )
  await screen.findByRole('textbox', { name: 'Your answer' })
}
const body = () => String(new FormData(screen.getByRole<HTMLFormElement>('form')).get('body'))
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

describe('RichTextField', () => {
  it('empties when its form does', async () => {
    await show()
    await press('Heading')
    expect(body()).toContain('heading')
    await press('Send')
    fireEvent.reset(screen.getByRole('form'))
    expect(body()).not.toContain('heading')
  })

  it('keeps what was written after the form was sent', async () => {
    await show()
    await press('Heading')
    await press('Send')
    await press('Bulleted list')
    fireEvent.reset(screen.getByRole('form'))
    expect(body()).toContain('bulletList')
  })
})
