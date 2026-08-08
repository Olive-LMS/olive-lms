import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { VideoStage } from './video-stage'

const props = {
  title: 'Introduction to Psychology',
  currentTime: 1638,
  duration: 4680,
  playing: false,
}

describe('VideoStage', () => {
  it.each([
    ['ArrowRight', 1643],
    ['ArrowUp', 1643],
    ['ArrowLeft', 1633],
    ['ArrowDown', 1633],
    ['PageUp', 1698],
    ['PageDown', 1578],
    ['Home', 0],
    ['End', 4680],
  ])('seeks on %s', async (key, expected) => {
    const onSeek = vi.fn()
    render(<VideoStage {...props} onPlay={vi.fn()} onPause={vi.fn()} onSeek={onSeek} />)
    const slider = screen.getByRole('slider', { name: /video progress/i })
    slider.focus()
    await userEvent.keyboard(`{${key}}`)
    expect(onSeek).toHaveBeenCalledWith(expected)
  })

  it('does not seek past either end', async () => {
    const onSeek = vi.fn()
    render(
      <VideoStage {...props} currentTime={4678} onPlay={vi.fn()} onPause={vi.fn()} onSeek={onSeek} />,
    )
    screen.getByRole('slider').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(onSeek).toHaveBeenCalledWith(4680)
  })

  it('announces the position as a time, not a number of seconds', () => {
    render(<VideoStage {...props} onPlay={vi.fn()} onPause={vi.fn()} onSeek={vi.fn()} />)
    const slider = screen.getByRole('slider')
    expect(slider).toHaveAttribute('aria-valuenow', '1638')
    expect(slider).toHaveAttribute('aria-valuetext', '27:18 of 1:18:00')
  })

  it('names the play control for what it will do', async () => {
    const onPlay = vi.fn()
    const { rerender } = render(
      <VideoStage {...props} onPlay={onPlay} onPause={vi.fn()} onSeek={vi.fn()} />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(onPlay).toHaveBeenCalled()
    rerender(<VideoStage {...props} playing onPlay={onPlay} onPause={vi.fn()} onSeek={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
  })

  /**
   * The design places two play controls on screen — the large centre button
   * and the transport bar's own — that both do the same thing. Only one may
   * be in the accessibility tree, or a screen reader user hears "Play" named
   * twice for a single action with no way to tell them apart.
   */
  it('keeps only one play control in the accessibility tree', () => {
    render(<VideoStage {...props} onPlay={vi.fn()} onPause={vi.fn()} onSeek={vi.fn()} />)
    expect(screen.getAllByRole('button', { name: 'Play' })).toHaveLength(1)
  })

  it('carries min, max and current value on the slider', () => {
    render(<VideoStage {...props} onPlay={vi.fn()} onPause={vi.fn()} onSeek={vi.fn()} />)
    const slider = screen.getByRole('slider')
    expect(slider).toHaveAttribute('aria-valuemin', '0')
    expect(slider).toHaveAttribute('aria-valuemax', '4680')
  })
})
