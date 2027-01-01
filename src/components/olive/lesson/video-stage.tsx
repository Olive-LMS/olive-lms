'use client'

import { useRef, type KeyboardEvent, type MouseEvent } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { Icon } from '@/components/olive/icon'
import { formatClock } from '@/lib/format'
import { cn } from '@/lib/utils'

export type VideoStageProps = {
  title: string
  currentTime: number
  duration: number
  playing: boolean
  onPlay(): void
  onPause(): void
  onSeek(seconds: number): void
  /** The element that plays, filling the frame. */
  children?: React.ReactNode
  /** Off for a provider that brings its own controls, whose terms forbid covering them. */
  hasControls?: boolean
  muted?: boolean
  onMute?(muted: boolean): void
  /** Left out when there is no transcript to make captions from. */
  captions?: boolean
  onCaptions?(shown: boolean): void
  speed?: number
  onSpeed?(speed: number): void
}

const SMALL_STEP_SECONDS = 5
const LARGE_STEP_SECONDS = 60
const SPEEDS = [1, 1.25, 1.5, 2, 0.75]

const CONTROL_CLASS =
  'grid size-6 shrink-0 place-items-center rounded-full bg-transparent p-0 text-inherit focus-visible:outline-video-scrim-foreground'

/**
 * The chrome around a lesson video: a dark frame, a centre play control, and
 * a keyboard-operable seek rail. What plays is the caller's, passed as
 * `children`: `currentTime`, `duration` and `playing` are read entirely from
 * props, and every control calls back (`onPlay`, `onPause`, `onSeek`) rather
 * than moving anything itself. `LessonVideo` is the caller that joins the two.
 * Full screen is the exception, because it is the frame that fills the screen,
 * controls and all.
 *
 * The design's own seek rail is `role="slider"` with a `tabIndex` and no key
 * handler at all — a slider a keyboard user cannot move. `handleKeyDown`
 * below is what makes it a real slider: the full arrow/Page/Home/End
 * pattern, each step clamped to `[0, duration]` through `seekClamped` so a
 * hold-down at either end cannot call `onSeek` with a value outside it.
 * `aria-valuenow` is the raw seconds a screen reader would read as a bare
 * number ("1638") — `aria-valuetext` overrides that with the same clock
 * reading (`27:18 of 1:18:00`) the visible labels show.
 *
 * The transport bar's own controls carry `focus-visible:outline-video-scrim-foreground`, a scoped
 * override of the app's base focus ring. That base rule paints its outline
 * in `--primary`, a colour measured and audited for the app's ordinary
 * light surfaces (`--background`, `--card`, `--muted`) — never for a
 * component's own opaque dark chrome, which `--video-scrim` is. `--primary`
 * against `--video-scrim` measures 2.89:1 in the light theme, under the 3:1
 * WCAG 1.4.11 floor a focus indicator needs; `--video-scrim-foreground`
 * against the same surface measures 13.28:1 light / 10.53:1 dark (see
 * `theme.contrast.test.ts`, which reads this override's colour back out of
 * this file rather than assuming it). The override changes only
 * `outline-color` — width and offset still come from the base rule, since
 * Tailwind's utility only sets the one property it names — so the ring
 * looks like the rest of the product everywhere except its colour. Nothing
 * outside the scrim is touched: this is not the same thing the rest of the
 * codebase avoids, which is a component silently *replacing* an audited
 * indicator with a worse one; this is a component measuring its own
 * surface and scoping a fix to exactly the controls that sit on it.
 */
export function VideoStage({
  title,
  currentTime,
  duration,
  playing,
  onPlay,
  onPause,
  onSeek,
  children,
  hasControls = true,
  muted = false,
  onMute,
  captions = false,
  onCaptions,
  speed = 1,
  onSpeed,
}: VideoStageProps) {
  const t = useTranslations('lesson.video')
  const format = useFormatter()
  const frame = useRef<HTMLDivElement>(null)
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

  const toggleFullScreen = () => {
    if (document.fullscreenElement) return void document.exitFullscreen()
    if (frame.current?.requestFullscreen) return void frame.current.requestFullscreen()
    // iPhones let only the video itself fill the screen.
    const video = frame.current?.querySelector('video') as
      (HTMLVideoElement & { webkitEnterFullscreen?(): void }) | null | undefined
    video?.webkitEnterFullscreen?.()
  }

  const percent = duration > 0 ? (Math.min(duration, Math.max(0, currentTime)) / duration) * 100 : 0

  return (
    <div role="region" aria-label={title} className="rounded-lg bg-card p-3.5 shadow-card-lg">
      <div
        ref={frame}
        className="relative grid h-[360px] place-items-center overflow-hidden rounded-md bg-video-frame text-white fullscreen:h-full fullscreen:rounded-none"
      >
        <div aria-hidden="true" className="absolute inset-0 bg-[image:var(--video-frame-wash)]" />

        {children}

        {hasControls && (
          <>
            {/* The centre play control is a visual duplicate of the transport
            bar's own play/pause button below — same action, same result.
            Only one of the two may be in the accessibility tree, or a
            screen reader announces "Play" twice for one action with no way
            to tell the pair apart. This one is hidden from it and pulled
            out of tab order; the bar's button is the one keyboard and
            screen-reader users actually reach. */}
            <button
              type="button"
              data-testid="video-stage-centre-play"
              aria-hidden="true"
              tabIndex={-1}
              onClick={toggle}
              className="relative z-[2] grid size-[72px] place-items-center rounded-full border-2 border-white/40 bg-white/12 text-white transition-transform duration-200 hover:scale-[1.06] hover:bg-white/20"
            >
              <Icon name={playing ? 'pause' : 'play'} size={24} aria-hidden />
            </button>

            {/* A recording plays from left to right in every language, and so do
            the controls of one. The arrow keys and the click on the rail
            count on it. */}
            <div
              dir="ltr"
              className="absolute inset-x-3 bottom-3 z-[2] flex items-center gap-2 rounded-full bg-video-scrim sm:gap-3 px-3 py-2 text-video-scrim-foreground"
            >
              <button
                type="button"
                aria-label={t(playing ? 'pause' : 'play')}
                onClick={toggle}
                className={CONTROL_CLASS}
              >
                <Icon name={playing ? 'pause' : 'play'} size={14} aria-hidden />
              </button>

              <span className="min-w-9 shrink-0 text-[11px] font-bold">
                {formatClock(currentTime)}
              </span>

              <div
                role="slider"
                tabIndex={0}
                aria-label={t('progress')}
                aria-valuemin={0}
                aria-valuemax={duration}
                aria-valuenow={currentTime}
                aria-valuetext={t('position', {
                  current: formatClock(currentTime),
                  total: formatClock(duration),
                })}
                onKeyDown={handleKeyDown}
                onClick={handleRailClick}
                className="relative h-[5px] flex-1 cursor-pointer rounded-[3px] bg-white/15 focus-visible:outline-video-scrim-foreground"
              >
                <div
                  className="absolute inset-y-0 start-0 rounded-[3px] bg-olive"
                  style={{ width: `${percent}%` }}
                />
                <div
                  className="absolute top-1/2 size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent-yellow"
                  style={{ insetInlineStart: `${percent}%` }}
                />
              </div>

              <span className="hidden shrink-0 text-[11px] font-bold sm:inline">
                {formatClock(duration)}
              </span>

              {onCaptions && (
                <button
                  type="button"
                  aria-label={t('captions')}
                  aria-pressed={captions}
                  onClick={() => onCaptions(!captions)}
                  className={cn(
                    CONTROL_CLASS,
                    captions && 'bg-video-scrim-foreground text-video-scrim',
                  )}
                >
                  <Icon name="captions" size={16} aria-hidden />
                </button>
              )}
              {onSpeed && (
                <button
                  type="button"
                  aria-label={t('speed', { speed })}
                  onClick={() => onSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!)}
                  className={cn(CONTROL_CLASS, 'hidden w-9 text-[11px] font-bold sm:grid')}
                >
                  {format.number(speed)}×
                </button>
              )}
              {onMute && (
                <button
                  type="button"
                  aria-label={t(muted ? 'unmute' : 'mute')}
                  onClick={() => onMute(!muted)}
                  className={CONTROL_CLASS}
                >
                  <Icon name={muted ? 'volume-off' : 'volume'} size={16} aria-hidden />
                </button>
              )}
              <button
                type="button"
                aria-label={t('fullScreen')}
                onClick={toggleFullScreen}
                className={CONTROL_CLASS}
              >
                <Icon name="expand" size={14} aria-hidden />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
