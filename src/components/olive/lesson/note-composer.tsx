'use client'

import { useState } from 'react'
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
  const video = useLessonVideo()
  const [at, setAt] = useState<number | null>(null)
  return (
    <ActionForm
      action={addNote}
      hidden={{ lessonId, atSeconds: at === null ? '' : String(at) }}
      submitLabel="Add note"
      adds
    >
      <TextAreaField
        label="New note"
        name="body"
        maxLength={5000}
        hint={
          at === null ? 'Only you can see your notes.' : `At ${formatCueTime(at)} in the video.`
        }
        onFocus={(event) => {
          if (hasVideo && event.currentTarget.value === '') setAt(video?.now() ?? null)
        }}
      />
    </ActionForm>
  )
}
