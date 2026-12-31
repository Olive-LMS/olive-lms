import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { TranscriptPanel } from './transcript-panel'
import type { CueView } from '@/server/queries/lesson'

// Real atSeconds/timeLabel pairs from `lesson.test.ts`'s pinned transcript
// for `lsn_psy101_6_2`, already in the ascending order `getLesson` sorts to.
const cues: readonly CueView[] = [
  { id: 'cue_1', atSeconds: 12, timeLabel: '00:12', text: 'Welcome back to the unit.' },
  { id: 'cue_2', atSeconds: 34, timeLabel: '00:34', text: 'Today we cover Carl Jung.' },
  { id: 'cue_3', atSeconds: 62, timeLabel: '01:02', text: 'Starting with psychoanalytic theory.' },
]

describe('TranscriptPanel', () => {
  it('renders a cue per entry with its timeLabel', () => {
    render(<TranscriptPanel cues={cues} />)
    for (const cue of cues) {
      expect(screen.getByText(cue.timeLabel)).toBeInTheDocument()
      expect(screen.getByText(cue.text)).toBeInTheDocument()
    }
  })

  it('orders the list by atSeconds', () => {
    render(<TranscriptPanel cues={cues} />)
    const rendered = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(rendered).toEqual(cues.map((cue) => `Play from ${cue.timeLabel}${cue.text}`))
  })

  it('headings the panel with an <h2>', () => {
    render(<TranscriptPanel cues={cues} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Video transcript' })).toBeInTheDocument()
  })
})
