import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FileField } from './file-field'

class FakeRequest {
  static sent: FakeRequest[] = []
  headers: Record<string, string> = {}
  upload: { onprogress?: (e: { loaded: number; total: number }) => void } = {}
  onload?: () => void
  onerror?: () => void
  status = 0
  response: unknown = null
  url = ''
  aborted = false
  open(_method: string, url: string) {
    this.url = url
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value
  }
  send() {
    FakeRequest.sent.push(this)
  }
  abort() {
    this.aborted = true
  }
  answer(status: number, response: unknown) {
    act(() => {
      this.status = status
      this.response = response
      this.onload?.()
    })
  }
}

const pdf = (name = 'essay.pdf', size = 3) => new File(['x'.repeat(size)], name)
const show = (props: Partial<React.ComponentProps<typeof FileField>> = {}) =>
  render(
    <form aria-label="Work" onSubmit={(event) => event.preventDefault()}>
      <FileField label="Files" courseId="crs_1" maxMb={1} max={2} {...props} />
      <button type="reset">Clear</button>
    </form>,
  )
const form = () => screen.getByRole<HTMLFormElement>('form')
const ids = () => new FormData(form()).getAll('fileId')
const choose = (...files: File[]) => userEvent.upload(screen.getByLabelText('Files'), files)

beforeEach(() => {
  FakeRequest.sent = []
  vi.stubGlobal('XMLHttpRequest', FakeRequest)
})

describe('FileField', () => {
  it('uploads at once, and sends the form only when the file has arrived', async () => {
    show()
    expect(form().checkValidity()).toBe(true)
    await choose(pdf('Résumé.pdf'))
    const [request] = FakeRequest.sent
    expect(request!.url).toBe('/api/files?course=crs_1')
    expect(request!.headers['x-file-name']).toBe(encodeURIComponent('Résumé.pdf'))
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
    expect(form().checkValidity()).toBe(false)

    request!.answer(200, { id: 'file_1', name: 'Résumé.pdf', size: 3 })
    expect(form().checkValidity()).toBe(true)
    expect(ids()).toEqual(['file_1'])
    expect(screen.getByRole('status')).toHaveTextContent('1 file ready.')
  })

  it('holds the form back over a file that failed, until it is removed', async () => {
    show()
    await choose(pdf())
    FakeRequest.sent[0]!.answer(429, { error: 'Too many.' })
    expect(screen.getByText('Too many.')).toBeInTheDocument()
    expect(form().checkValidity()).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Remove essay.pdf' }))
    expect(form().checkValidity()).toBe(true)
    expect(ids()).toEqual([])
  })

  it('says so when the connection drops', async () => {
    show()
    await choose(pdf())
    act(() => FakeRequest.sent[0]!.onerror?.())
    expect(screen.getByText(/didn’t get through/)).toBeInTheDocument()
  })

  it('does not send a file that is too large or empty', async () => {
    show()
    await choose(pdf('big.pdf', 1_000_001), pdf('none.pdf', 0))
    expect(FakeRequest.sent).toHaveLength(0)
    expect(screen.getByText('Files can be at most 1 MB.')).toBeInTheDocument()
    expect(screen.getByText('That file is empty.')).toBeInTheDocument()
  })

  it('stops an upload that is removed on its way', async () => {
    show()
    await choose(pdf())
    await userEvent.click(screen.getByRole('button', { name: 'Remove essay.pdf' }))
    expect(FakeRequest.sent[0]!.aborted).toBe(true)
  })

  it('takes no more files than the form does', async () => {
    show()
    await choose(pdf('a'), pdf('b'))
    await choose(pdf('c'))
    FakeRequest.sent.forEach((r, i) => r.answer(200, { id: `file_${i}`, name: 'x', size: 1 }))
    expect(form().checkValidity()).toBe(false)
  })

  it('starts from the file a block has, and replaces it with another', async () => {
    show({ max: 1, required: true, defaultValue: { id: 'file_old', name: 'old.pdf', size: 5 } })
    expect(ids()).toEqual(['file_old'])
    await choose(pdf())
    FakeRequest.sent[0]!.answer(200, { id: 'file_new', name: 'essay.pdf', size: 3 })
    expect(ids()).toEqual(['file_new'])
  })

  it('empties with its form, and then needs a file again', async () => {
    show({ required: true })
    expect(form().checkValidity()).toBe(false)
    await choose(pdf())
    FakeRequest.sent[0]!.answer(200, { id: 'file_1', name: 'essay.pdf', size: 3 })
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(ids()).toEqual([])
    expect(form().checkValidity()).toBe(false)
  })

  it('keeps a file that was chosen after the form was sent', async () => {
    show()
    await choose(pdf('sent.pdf'))
    FakeRequest.sent[0]!.answer(200, { id: 'file_1', name: 'sent.pdf', size: 3 })
    fireEvent.submit(form())
    await choose(pdf('next.pdf'))
    fireEvent.reset(form())
    expect(ids()).toEqual([])
    FakeRequest.sent[1]!.answer(200, { id: 'file_2', name: 'next.pdf', size: 3 })
    expect(ids()).toEqual(['file_2'])
  })
})
