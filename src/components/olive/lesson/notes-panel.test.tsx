import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { NotesPanel } from './notes-panel'
import type { NoteView } from '@/server/queries/lesson'

// Real atSeconds/timeLabel pairs from `lesson.test.ts`'s pinned notes for
// `lsn_psy101_6_2` — the second one is what pins '01:15' below.
const notes: readonly NoteView[] = [
  { id: 'note_1', atSeconds: 1, timeLabel: '00:01', body: 'Remember this definition.' },
  { id: 'note_2', atSeconds: 75, timeLabel: '01:15', body: 'Good example of the concept here.' },
]

describe('NotesPanel', () => {
  it('renders notes read-only while nothing can be saved', () => {
    render(<NotesPanel notes={notes} />)
    expect(screen.queryByRole('button', { name: /add note/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /edit note/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /delete note/i })).toBeNull()
  })

  it('shows each note against its timestamp', () => {
    render(<NotesPanel notes={notes} />)
    expect(screen.getByText('01:15')).toBeInTheDocument()
  })

  it("shows every note's body text", () => {
    render(<NotesPanel notes={notes} />)
    expect(screen.getByText('Good example of the concept here.')).toBeInTheDocument()
  })

  it('headings the panel with an <h2>', () => {
    render(<NotesPanel notes={notes} />)
    expect(screen.getByRole('heading', { level: 2, name: 'My notes' })).toBeInTheDocument()
  })
})
