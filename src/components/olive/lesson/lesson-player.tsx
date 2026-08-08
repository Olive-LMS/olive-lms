'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Icon } from '@/components/olive/icon'
import { VideoStage } from '@/components/olive/lesson/video-stage'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/sonner'

export type LessonPlayerProps = {
  title: string
  courseHref: string
  durationSeconds: number
  positionSeconds: number
  completed: boolean
}

/**
 * Owns the one slice of state the lesson screen has to react to live: the
 * video's playhead, whether it is playing, and whether this lesson has been
 * marked complete. Everything else on the page — the stepper, the
 * transcript, the notes — is server-rendered straight from `getLesson` and
 * never changes after paint, so none of it needs to live behind this
 * boundary.
 *
 * `currentTime` only ever moves in response to a real user action —
 * `onSeek`'s argument, or the position it is seeded with — never on a
 * timer. `VideoStage` has no media element behind it (see its own file
 * comment: "no media element, no playback engine, and no asset of its
 * own"), so a `setInterval` that advanced the playhead while `playing` is
 * true would animate a video that is not actually running — a control that
 * looks like it is doing something it is not, the same failure mode this
 * screen's notes panel avoids by rendering no controls it cannot back with
 * real behaviour. `onPlay` / `onPause` here only flip the boolean the
 * transport bar's icon reads.
 *
 * Marking complete is different: it is a real, if optimistic, state change
 * — `completed` flips and stays flipped for the rest of this session — and
 * the toast it raises says exactly that and nothing more.
 */
export function LessonPlayer({
  title,
  courseHref,
  durationSeconds,
  positionSeconds,
  completed: initialCompleted,
}: LessonPlayerProps) {
  const [currentTime, setCurrentTime] = useState(positionSeconds)
  const [playing, setPlaying] = useState(false)
  const [completed, setCompleted] = useState(initialCompleted)

  const markComplete = () => {
    setCompleted(true)
    toast.success('Lesson marked complete')
  }

  return (
    <div>
      <VideoStage
        title={title}
        currentTime={currentTime}
        duration={durationSeconds}
        playing={playing}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onSeek={setCurrentTime}
        actions={
          <div className="mt-3 flex items-center justify-end gap-2">
            <Button asChild variant="default" size="sm">
              <Link href={courseHref}>
                <Icon name="caret-left" size={12} aria-hidden />
                Back to unit
              </Link>
            </Button>
            <Button
              type="button"
              variant={completed ? 'mint' : 'olive'}
              size="sm"
              disabled={completed}
              onClick={markComplete}
            >
              {completed ? (
                <>
                  <Icon name="check" size={14} aria-hidden />
                  Completed
                </>
              ) : (
                <>
                  Mark complete
                  <Icon name="caret-right" size={12} aria-hidden />
                </>
              )}
            </Button>
          </div>
        }
      />
    </div>
  )
}
