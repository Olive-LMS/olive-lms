'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { toCaptions, type Cue } from '@/lib/transcript'
import { parseVideoLink, type VideoSource } from '@/lib/video-link'
import { savePosition } from '@/server/learning/lesson-actions'
import { useLessonVideo } from './video-context'
import { VideoStage } from './video-stage'

type SitePlayer = React.ComponentType<
  React.ComponentProps<'video'> & { config?: Record<string, unknown> }
>

/** Only fetched for a lesson that plays from the site in question. */
const SITE_PLAYERS = {
  youtube: dynamic(() => import('youtube-video-element/react'), { ssr: false }) as SitePlayer,
  vimeo: dynamic(() => import('vimeo-video-element/react'), { ssr: false }) as SitePlayer,
}

/** Left to itself the YouTube element turns captions on for everybody. */
const YOUTUBE_CONFIG = { cc_load_policy: null }

/** How far playback gets before the place is saved again. */
const SAVE_EVERY_SECONDS = 15

/**
 * A lesson's video, playing. A file gets Olive's own controls; YouTube and
 * Vimeo keep theirs. Either way the element underneath speaks the browser's
 * media interface, so everything here is written once against that.
 *
 * With a `lessonId` the student's place is saved as it plays, when it pauses
 * and when the page is left.
 */
export function LessonVideo({
  lessonId,
  url,
  title,
  durationSeconds,
  startAt = 0,
  cues,
}: {
  lessonId?: string
  url: string
  title: string
  /** The lesson's stated length, used until the video says its own. */
  durationSeconds: number
  startAt?: number
  cues: readonly Cue[]
}) {
  const t = useTranslations('lesson.video')
  const source = parseVideoLink(url)
  const isFile = source?.provider === 'file'
  const context = useLessonVideo()
  const media = useRef<HTMLVideoElement>(null)
  const place = useRef(startAt)
  const savedAt = useRef(startAt)
  const hasPlayed = useRef(false)
  const [currentTime, setCurrentTime] = useState(startAt)
  const [duration, setDuration] = useState(durationSeconds)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [captions, setCaptions] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [failed, setFailed] = useState(false)

  const save = useCallback(() => {
    if (!lessonId || place.current === savedAt.current) return
    savedAt.current = place.current
    const form = new FormData()
    form.set('lessonId', lessonId)
    form.set('seconds', String(place.current))
    // Nothing to tell anyone when it fails: the next save carries the same news.
    savePosition({}, form).catch(() => {})
  }, [lessonId])

  const moveTo = useCallback((seconds: number) => {
    place.current = Math.floor(seconds)
    setCurrentTime(place.current)
  }, [])

  const seek = useCallback(
    (seconds: number) => {
      if (media.current) media.current.currentTime = seconds
      moveTo(seconds)
    },
    [moveTo],
  )

  const attach = context?.attach
  useEffect(() => {
    attach?.({ seek, now: () => place.current })
    return () => attach?.(null)
  }, [attach, seek])

  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && save()
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      save()
    }
  }, [save])

  const captionTrack = useMemo(
    () =>
      cues.length > 0
        ? `data:text/vtt;charset=utf-8,${encodeURIComponent(toCaptions(cues, durationSeconds))}`
        : null,
    [cues, durationSeconds],
  )

  // YouTube is told where to start in its address. Moving it there afterwards
  // would start it playing, and swap its picture and play button for a blank.
  const [openedAt] = useState(() =>
    source?.provider === 'youtube' && startAt < (durationSeconds || Infinity) - 5 ? startAt : 0,
  )

  const events = {
    onPlay: () => {
      hasPlayed.current = true
      setPlaying(true)
    },
    onPause: () => {
      setPlaying(false)
      save()
    },
    onTimeUpdate: (event: React.SyntheticEvent<HTMLVideoElement>) => {
      const video = event.currentTarget
      // Until the metadata is in, or on another site until it has played, the
      // element can report the start and not the place it was asked for.
      if (video.readyState === 0 || (!isFile && !hasPlayed.current)) return
      moveTo(video.currentTime)
      if (Math.abs(place.current - savedAt.current) >= SAVE_EVERY_SECONDS) save()
    },
    onLoadedMetadata: (event: React.SyntheticEvent<HTMLVideoElement>) => {
      const video = event.currentTarget
      // Another site may not know its video's length yet.
      const length = video.duration > 0 ? video.duration : durationSeconds
      if (Number.isFinite(length)) setDuration(Math.floor(length))
      // Someone who had reached the end is here to watch it again.
      const from = place.current < (length || Infinity) - 5 ? place.current : 0
      if (from !== openedAt) video.currentTime = from
      moveTo(from)
    },
    onError: () => setFailed(true),
  }

  if (!source || failed) {
    return (
      <p role="alert" className="rounded-lg bg-card p-5 text-sm text-foreground shadow-card-lg">
        {t('failed')}
      </p>
    )
  }

  const SitePlayer = source.provider === 'file' ? null : SITE_PLAYERS[source.provider]
  return (
    <VideoStage
      title={title}
      currentTime={currentTime}
      duration={duration}
      playing={playing}
      hasControls={isFile}
      onPlay={() => void media.current?.play().catch(() => setPlaying(false))}
      onPause={() => media.current?.pause()}
      onSeek={seek}
      muted={muted}
      onMute={(next) => {
        setMuted(next)
        if (media.current) media.current.muted = next
      }}
      speed={speed}
      onSpeed={(next) => {
        setSpeed(next)
        if (media.current) media.current.playbackRate = next
      }}
      captions={captions}
      onCaptions={
        captionTrack
          ? (shown) => {
              setCaptions(shown)
              const track = media.current?.textTracks[0]
              if (track) track.mode = shown ? 'showing' : 'hidden'
            }
          : undefined
      }
    >
      {SitePlayer ? (
        <SitePlayer
          ref={media}
          src={siteAddress(source, openedAt)}
          config={source.provider === 'youtube' ? YOUTUBE_CONFIG : undefined}
          controls
          playsInline
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          {...events}
        />
      ) : (
        <video
          ref={media}
          src={source.url}
          preload="metadata"
          playsInline
          className="absolute inset-0 size-full object-contain"
          {...events}
        >
          {captionTrack && <track kind="captions" label={t('captionTrack')} src={captionTrack} />}
        </video>
      )}
    </VideoStage>
  )
}

/** YouTube's privacy-enhanced address keeps what is watched here out of a student's own feed. */
function siteAddress({ provider, url }: VideoSource, startAt: number) {
  if (provider !== 'youtube') return url
  const address = url.replace('www.youtube.com', 'www.youtube-nocookie.com')
  return startAt > 0 ? `${address}&t=${startAt}s` : address
}
