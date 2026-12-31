import { startTransition, useState } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { toast } from '@/components/ui/sonner'
import type { FormAction } from '@/lib/form-state'
import { ActionButton } from './action-button'
import { ActionForm } from './action-form'
import { Disclosure } from './disclosure'
import { CheckField, Field, SelectField, TextAreaField } from './field'

const answer = (state: Awaited<ReturnType<FormAction>>) => vi.fn<FormAction>(async () => state)

describe('ActionForm', () => {
  it('sends what was typed along with what the form is about', async () => {
    const action = answer({ done: 'Saved.' })
    render(
      <ActionForm action={action} hidden={{ courseId: 'crs_1' }} submitLabel="Save">
        <Field label="Title" name="title" />
      </ActionForm>,
    )
    await userEvent.type(screen.getByLabelText('Title'), 'Unit one')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    const sent = Object.fromEntries(action.mock.calls[0]![1])
    expect(sent).toEqual({ courseId: 'crs_1', title: 'Unit one' })
  })

  it('says why it was refused and keeps what was typed', async () => {
    render(
      <ActionForm action={answer({ error: 'Too long.' })} submitLabel="Save" adds>
        <Field label="Title" name="title" />
      </ActionForm>,
    )
    await userEvent.type(screen.getByLabelText('Title'), 'Unit one')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Too long.'))
    expect(screen.getByLabelText('Title')).toHaveValue('Unit one')
  })

  it('empties itself after adding, and folds away after editing', async () => {
    const { container } = render(
      <>
        <ActionForm action={answer({ done: 'Added.' })} submitLabel="Add" adds>
          <Field label="New title" name="title" />
        </ActionForm>
        <Disclosure label="Edit">
          <ActionForm action={answer({ done: 'Saved.' })} submitLabel="Save">
            <Field label="Old title" name="title" defaultValue="Before" />
          </ActionForm>
        </Disclosure>
      </>,
    )
    await userEvent.type(screen.getByLabelText('New title'), 'One')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(screen.getByLabelText('New title')).toHaveValue(''))

    const details = container.querySelector('details')!
    details.open = true
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(details.open).toBe(false))
  })
})

describe('what is typed while a form that adds something is still saving', () => {
  it('is kept for the next one, and the rest is emptied', async () => {
    let finish!: (state: Awaited<ReturnType<FormAction>>) => void
    const action = vi.fn<FormAction>(() => new Promise((resolve) => (finish = resolve)))
    render(
      <ActionForm action={action} submitLabel="Add" adds>
        <Field label="Title" name="title" />
        <Field label="Subtitle" name="subtitle" />
        <TextAreaField label="About" name="about" />
        <SelectField
          label="Kind"
          name="kind"
          defaultValue="video"
          options={[
            { value: 'video', label: 'Video' },
            { value: 'reading', label: 'Reading' },
          ]}
        />
        <CheckField label="Required" name="required" />
        <CheckField label="Hidden" name="hidden" />
      </ActionForm>,
    )
    const title = screen.getByLabelText('Title')
    await userEvent.type(title, 'Ponds')
    await userEvent.type(screen.getByLabelText('Subtitle'), 'Still water')
    await userEvent.type(screen.getByLabelText('About'), 'Frogs')
    await userEvent.click(screen.getByLabelText('Hidden'))
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()

    await userEvent.clear(title)
    await userEvent.type(title, 'Seasons')
    await userEvent.selectOptions(screen.getByLabelText('Kind'), 'reading')
    await userEvent.click(screen.getByLabelText('Required'))
    await act(async () => finish({ done: 'Added.' }))

    expect(title).toHaveValue('Seasons')
    expect(screen.getByLabelText('Kind')).toHaveValue('reading')
    expect(screen.getByLabelText('Required')).toBeChecked()
    expect(screen.getByLabelText('Subtitle')).toHaveValue('')
    expect(screen.getByLabelText('About')).toHaveValue('')
    expect(screen.getByLabelText('Hidden')).not.toBeChecked()
  })
})

describe('a form that what it saved replaces', () => {
  it('still says that it saved', async () => {
    const success = vi.spyOn(toast, 'success')
    function Page() {
      const [mark, setMark] = useState('')
      return (
        <ActionForm
          key={mark}
          action={async (_previous, form) => {
            startTransition(() => setMark(String(form.get('mark'))))
            return { done: 'Saved 1 mark.' }
          }}
          submitLabel="Save"
        >
          <Field label="Mark" name="mark" defaultValue={mark} />
        </ActionForm>
      )
    }
    render(<Page />)
    await userEvent.type(screen.getByLabelText('Mark'), '18')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(success).toHaveBeenCalledExactlyOnceWith('Saved 1 mark.'))
  })
})

describe('ActionButton', () => {
  it('asks before something that cannot be undone', async () => {
    const action = answer({ done: 'Deleted.' })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    render(
      <ActionButton action={action} values={{ id: '1' }} confirm="Delete it?">
        Delete
      </ActionButton>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(confirm).toHaveBeenCalledWith('Delete it?')
    expect(action).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(action).toHaveBeenCalledOnce()
  })
})
