'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { ActionForm } from '@/components/olive/form/action-form'
import { TextAreaField } from '@/components/olive/form/field'
import { formatCueTime } from '@/lib/format'
import { addNote } from '@/server/learning/lesson-actions'
import { useLessonVideo } from './video-context'

/**
 * Writes a note. With a video, it belongs to the moment the writing started:
 * by the time it is saved the video has moved on.
 */
export function NoteComposer({ lessonId, hasVideo }: { lessonId: string; hasVideo: boolean }) {
  const t = useTranslations('lesson.notes')
  const video = useLessonVideo()
  const [at, setAt] = useState<number | null>(null)
  return (
    <ActionForm
      action={addNote}
      hidden={{ lessonId, atSeconds: at === null ? '' : String(at) }}
      submitLabel={t('add')}
      adds
    >
      <TextAreaField
        label={t('new')}
        name="body"
        maxLength={5000}
        hint={at === null ? t('private') : t('at', { time: formatCueTime(at) })}
        onFocus={(event) => {
          if (hasVideo && event.currentTarget.value === '') setAt(video?.now() ?? null)
        }}
      />
    </ActionForm>
  )
}
