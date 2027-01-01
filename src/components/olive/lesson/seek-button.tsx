'use client'

import { useTranslations } from 'next-intl'
import { useLessonVideo } from './video-context'

/** A time that moves the video to itself. */
export function SeekButton({
  seconds,
  children,
  ...props
}: { seconds: number } & Omit<React.ComponentProps<'button'>, 'type' | 'onClick'>) {
  const t = useTranslations('lesson.video')
  const video = useLessonVideo()
  return (
    <button type="button" onClick={() => video?.seek(seconds)} {...props}>
      {t.rich('playFrom', {
        hidden: (words) => <span className="sr-only">{words}</span>,
        time: () => children,
      })}
    </button>
  )
}
