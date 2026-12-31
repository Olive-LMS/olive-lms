'use client'

import { createContext, useCallback, useContext, useMemo, useRef } from 'react'

type Player = { seek(seconds: number): void; now(): number }

const LessonVideoContext = createContext<(Player & { attach(player: Player | null): void }) | null>(
  null,
)

/**
 * Lets the transcript and the notes reach the lesson's video. They sit in
 * different parts of the page and are rendered on the server, so the player
 * attaches itself here and they look it up.
 */
export function LessonVideoProvider({ children }: { children: React.ReactNode }) {
  const player = useRef<Player | null>(null)
  const attach = useCallback((next: Player | null) => {
    player.current = next
  }, [])
  const value = useMemo(
    () => ({
      attach,
      seek: (seconds: number) => player.current?.seek(seconds),
      now: () => player.current?.now() ?? 0,
    }),
    [attach],
  )
  return <LessonVideoContext value={value}>{children}</LessonVideoContext>
}

export const useLessonVideo = () => useContext(LessonVideoContext)

/** A time that moves the video to itself. */
export function SeekButton({
  seconds,
  children,
  ...props
}: { seconds: number } & Omit<React.ComponentProps<'button'>, 'type' | 'onClick'>) {
  const video = useLessonVideo()
  return (
    <button type="button" onClick={() => video?.seek(seconds)} {...props}>
      <span className="sr-only">Play from </span>
      {children}
    </button>
  )
}
