import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NowLine } from './now-line'

describe('NowLine', () => {
  it('sits where it is told', () => {
    const { container } = render(<NowLine topPx={360} timeLabel="12:30" />)
    expect(container.firstElementChild).toHaveStyle({ top: '360px' })
  })

  it('announces the current time rather than leaving it to the marker’s position', () => {
    render(<NowLine topPx={360} timeLabel="12:30" />)
    expect(screen.getByText(/12:30/)).toBeInTheDocument()
  })

  // Nothing above rules out the marker reaching for the design's own
  // --accent-red, which is reserved for non-text use and is not the pair
  // audited for text at AA — a real mistake this codebase has made with this
  // exact token before (theme.css's own comment on --destructive vs.
  // --accent-red). Matched against the whole render, not one element, since
  // the rule applies to the pill, the dot, and the rule alike.
  it('never paints the time label on --accent-red, which is reserved for non-text', () => {
    const { container } = render(<NowLine topPx={0} timeLabel="08:00" />)
    expect(container.innerHTML).not.toMatch(/accent-red/)
  })

  // "Announces the current time" above only proves the text is present in
  // the document, not that anything reaches the accessibility tree — an
  // aria-hidden wrapper would still leave `getByText` passing while removing
  // the one place the current time is exposed to a screen reader.
  it('exposes the time to the accessibility tree, unlike the rest of a pointer-events-none marker', () => {
    const { container } = render(<NowLine topPx={0} timeLabel="08:00" />)
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull()
  })
})
