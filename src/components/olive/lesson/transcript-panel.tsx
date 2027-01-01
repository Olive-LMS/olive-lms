import { useTranslations } from 'next-intl'
import { ClientMessages } from '@/i18n/client-messages'
import type { CueView } from '@/server/queries/lesson'
import { SeekButton } from './seek-button'

/**
 * The video's transcript, one line per cue. `getLesson` already sorts
 * `transcript` by `atSeconds` before this ever sees it, so this stays a
 * plain read of the array in the order it was handed — it does not re-sort,
 * the same way no other Olive composite recomputes an invariant its query
 * already guarantees. A cue's time plays the video from there.
 *
 * The design's own "Expand transcript" button is not reproduced. It has no
 * onClick even in the source mock — clicking it would do nothing — and
 * unlike this codebase's other inert placeholders (a "Syllabus" tab that
 * genuinely has no screen yet), a transcript is already fully visible here:
 * a button promising to expand it into something it already is would be a
 * control that does nothing dressed up as one that does, the same failure
 * mode the notes panel avoids by omitting its own non-functional controls.
 */
export function TranscriptPanel({ cues }: { cues: readonly CueView[] }) {
  const t = useTranslations('lesson')
  return (
    <div className="rounded-md bg-card p-5 shadow-[0_0_0_1px_var(--border)]">
      <h2 className="mb-2.5 text-[15px] font-bold text-foreground">{t('transcript')}</h2>
      <ClientMessages of={['lesson']}>
        <ul role="list">
          {cues.map((cue) => (
            <li
              key={cue.id}
              className="grid grid-cols-[48px_1fr] gap-3.5 py-1.5 text-[13px] leading-[1.55]"
            >
              <SeekButton
                seconds={cue.atSeconds}
                className="self-start text-start text-xs font-semibold text-muted-foreground-subtle underline-offset-2 hover:underline"
              >
                {cue.timeLabel}
              </SeekButton>
              <span className="text-foreground">{cue.text}</span>
            </li>
          ))}
        </ul>
      </ClientMessages>
    </div>
  )
}
