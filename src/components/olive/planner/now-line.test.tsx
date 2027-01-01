import { render, screen } from '@/test/render'
import { describe, expect, it } from 'vitest'
import { NowLine } from './now-line'

describe('NowLine', () => {
  it('sits where it is told', () => {
    const { container } = render(<NowLine topPx={360} at="2026-05-20T12:30:00.000Z" />)
    expect(container.firstElementChild).toHaveStyle({ top: '360px' })
  })

  it('announces the current time rather than leaving it to the marker’s position', () => {
    render(<NowLine topPx={360} at="2026-05-20T12:30:00.000Z" />)
    expect(screen.getByText('12:30 PM')).toBeInTheDocument()
  })

  // Nothing above rules out the marker reaching for the design's own
  // --accent-red, which is reserved for non-text use and is not the pair
  // audited for text at AA — exactly the confusion theme.css's own comment
  // on --destructive vs. --accent-red warns against. Matched against the
  // whole render, not one element, since the rule applies to the pill, the
  // dot, and the rule alike.
  it('never paints the time label on --accent-red, which is reserved for non-text', () => {
    const { container } = render(<NowLine topPx={0} at="2026-05-20T08:00:00.000Z" />)
    expect(container.innerHTML).not.toMatch(/accent-red/)
  })

  // "Announces the current time" above only shows the text is present in
  // the document, not that anything reaches the accessibility tree — an
  // aria-hidden wrapper would still leave `getByText` passing while removing
  // the one place the current time is exposed to a screen reader.
  it('exposes the time to the accessibility tree, unlike the rest of a pointer-events-none marker', () => {
    const { container } = render(<NowLine topPx={0} at="2026-05-20T08:00:00.000Z" />)
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull()
  })
})
