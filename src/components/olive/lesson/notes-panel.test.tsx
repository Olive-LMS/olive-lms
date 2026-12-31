import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { NoteView } from '@/server/queries/lesson'
import { NotesPanel } from './notes-panel'

vi.mock('@/server/learning/lesson-actions', () => ({
  addNote: vi.fn(),
  updateNote: vi.fn(),
  deleteNote: vi.fn(),
}))

const notes: readonly NoteView[] = [
  { id: 'note_1', atSeconds: 75, timeLabel: '01:15', body: 'Good example here.' },
  { id: 'note_2', atSeconds: null, timeLabel: null, body: 'Ask about the essay.' },
]

describe('NotesPanel', () => {
  it('shows each note, with its time where it has one', () => {
    render(<NotesPanel lessonId="lsn_1" hasVideo notes={notes} />)
    // With no stylesheet the hidden "Play from " is inline, and the name is read
    // without the space that ends it.
    expect(screen.getByRole('button', { name: /^Play from ?01:15$/ })).toBeInTheDocument()
    expect(screen.getAllByText('Ask about the essay.')[0]).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  it('does not offer to play a video that is gone', () => {
    render(<NotesPanel lessonId="lsn_1" hasVideo={false} notes={notes} />)
    expect(screen.getByText('01:15')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /play from/i })).toBeNull()
  })

  it('headings the panel with an <h2>', () => {
    render(<NotesPanel lessonId="lsn_1" hasVideo notes={[]} />)
    expect(screen.getByRole('heading', { level: 2, name: 'My notes' })).toBeInTheDocument()
  })
})
