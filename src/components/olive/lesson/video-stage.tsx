'use client'

import type { KeyboardEvent, MouseEvent } from 'react'
import { Icon } from '@/components/olive/icon'
import { formatClock } from '@/lib/format'

export type VideoStageProps = {
  title: string
  currentTime: number
  duration: number
  playing: boolean
  onPlay(): void
  onPause(): void
  onSeek(seconds: number): void
}

const SMALL_STEP_SECONDS = 5
const LARGE_STEP_SECONDS = 60

/**
 * The chrome around a lesson video: a dark frame, a centre play control, and
 * a keyboard-operable seek rail. This owns no media element, no playback
 * engine, and no asset of its own — `currentTime`, `duration`, and `playing`
 * are read entirely from props, and every control calls back to the caller
 * (`onPlay`, `onPause`, `onSeek`) rather than mutating anything itself. This
 * is the seam a real player plugs in behind: it would own the actual
 * `<video>` element, drive `currentTime` from its own timeupdate event, and
 * call `onSeek` when a caller (or this component) asks it to move — nothing
 * above that seam has to change when the engine behind it does.
 *
 * The design's own seek rail is `role="slider"` with a `tabIndex` and no key
 * handler at all — a slider a keyboard user cannot move. `handleKeyDown`
 * below is what makes it a real slider: the full arrow/Page/Home/End
 * pattern, each step clamped to `[0, duration]` through `seekClamped` so a
 * hold-down at either end cannot call `onSeek` with a value outside it.
 * `aria-valuenow` is the raw seconds a screen reader would read as a bare
 * number ("1638") — `aria-valuetext` overrides that with the same clock
 * reading (`27:18 of 1:18:00`) the visible labels show.
 */
export function VideoStage({
  title,
  currentTime,
  duration,
  playing,
  onPlay,
  onPause,
  onSeek,
}: VideoStageProps) {
  const toggle = playing ? onPause : onPlay

  const seekClamped = (next: number) => {
    onSeek(Math.min(duration, Math.max(0, next)))
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        event.preventDefault()
        seekClamped(currentTime + SMALL_STEP_SECONDS)
        return
      case 'ArrowLeft':
      case 'ArrowDown':
        event.preventDefault()
        seekClamped(currentTime - SMALL_STEP_SECONDS)
        return
      case 'PageUp':
        event.preventDefault()
        seekClamped(currentTime + LARGE_STEP_SECONDS)
        return
      case 'PageDown':
        event.preventDefault()
        seekClamped(currentTime - LARGE_STEP_SECONDS)
        return
      case 'Home':
        event.preventDefault()
        seekClamped(0)
        return
      case 'End':
        event.preventDefault()
        seekClamped(duration)
        return
      default:
        return
    }
  }

  // Mirrors the design's own click-to-seek on `.vc-rail`. Guarded against a
  // zero-width rail (a click before layout has run) so it never asks
  // `onSeek` to divide by zero.
  const handleRailClick = (event: MouseEvent<HTMLDivElement>) => {
    const rail = event.currentTarget.getBoundingClientRect()
    if (rail.width <= 0) return
    const ratio = (event.clientX - rail.left) / rail.width
    seekClamped(ratio * duration)
  }

  const percent = duration > 0 ? (Math.min(duration, Math.max(0, currentTime)) / duration) * 100 : 0

  return (
    <div role="region" aria-label={title} className="mt-4 rounded-lg bg-card p-3.5 shadow-card-lg">
      <div className="relative grid h-[360px] place-items-center overflow-hidden rounded-md bg-[#1C1C28] text-white">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_20%_30%,rgba(81,182,136,0.25),transparent_50%),radial-gradient(circle_at_80%_70%,rgba(62,123,250,0.22),transparent_55%),linear-gradient(180deg,#1C1C28,#2A2A3D)]"
        />

        {/* The centre play control is a visual duplicate of the transport
            bar's own play/pause button below — same action, same result.
            Only one of the two may be in the accessibility tree, or a
            screen reader announces "Play" twice for one action with no way
            to tell the pair apart. This one is hidden from it and pulled
            out of tab order; the bar's button is the one keyboard and
            screen-reader users actually reach. */}
        <button
          type="button"
          aria-hidden="true"
          tabIndex={-1}
          onClick={toggle}
          className="relative z-[2] grid size-[72px] place-items-center rounded-full border-2 border-white/40 bg-white/12 text-white transition-transform duration-200 hover:scale-[1.06] hover:bg-white/20"
        >
          <Icon name={playing ? 'pause' : 'play'} size={24} aria-hidden />
        </button>

        <div className="absolute inset-x-3 bottom-3 z-[2] flex items-center gap-3 rounded-full bg-video-scrim px-3 py-2 text-video-scrim-foreground">
          <button
            type="button"
            aria-label={playing ? 'Pause' : 'Play'}
            onClick={toggle}
            className="grid shrink-0 place-items-center bg-transparent p-0 text-inherit"
          >
            <Icon name={playing ? 'pause' : 'play'} size={14} aria-hidden />
          </button>

          <span className="min-w-9 shrink-0 text-[11px] font-bold">{formatClock(currentTime)}</span>

          <div
            role="slider"
            tabIndex={0}
            aria-label="Video progress"
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={currentTime}
            aria-valuetext={`${formatClock(currentTime)} of ${formatClock(duration)}`}
            onKeyDown={handleKeyDown}
            onClick={handleRailClick}
            className="relative h-[5px] flex-1 cursor-pointer rounded-[3px] bg-white/15"
          >
            <div
              className="absolute inset-y-0 left-0 rounded-[3px] bg-olive"
              style={{ width: `${percent}%` }}
            />
            <div
              className="absolute top-1/2 size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent-yellow"
              style={{ left: `${percent}%` }}
            />
          </div>

          <span className="shrink-0 text-[11px] font-bold">{formatClock(duration)}</span>
        </div>
      </div>
    </div>
  )
}
