import { useTranslations } from 'next-intl'
import { ActionButton } from '@/components/olive/form/action-button'
import { ActionForm } from '@/components/olive/form/action-form'
import { Disclosure } from '@/components/olive/form/disclosure'
import { TextAreaField } from '@/components/olive/form/field'
import { Icon } from '@/components/olive/icon'
import { ClientMessages } from '@/i18n/client-messages'
import { deleteNote, updateNote } from '@/server/learning/lesson-actions'
import type { NoteView } from '@/server/queries/lesson'
import { NoteComposer } from './note-composer'
import { SeekButton } from './seek-button'

const TIME_CLASS =
  'inline-flex items-center gap-1.5 border-b border-dashed border-olive-mint pb-0.5 text-xs font-bold text-primary-strong'

/** The learner's own notes on this lesson, and somewhere to write another. */
export function NotesPanel({
  lessonId,
  hasVideo,
  notes,
}: {
  lessonId: string
  hasVideo: boolean
  notes: readonly NoteView[]
}) {
  const t = useTranslations('lesson.notes')
  return (
    <section
      aria-labelledby="notes-heading"
      className="rounded-lg bg-note-surface p-4 pb-3 shadow-card-lg"
    >
      <h2 id="notes-heading" className="mb-3 text-sm font-bold text-foreground">
        {t('title')}
      </h2>
      <ClientMessages of={['lesson']}>
        <NoteComposer lessonId={lessonId} hasVideo={hasVideo} />

        {notes.length > 0 && (
          <ul role="list" className="mt-5 flex flex-col gap-3.5">
            {notes.map((note) => {
              const values = { lessonId, noteId: note.id }
              const time = note.timeLabel ?? 'none'
              return (
                <li key={note.id}>
                  {note.timeLabel !== null &&
                    (hasVideo ? (
                      <SeekButton seconds={note.atSeconds!} className={TIME_CLASS}>
                        <Icon name="video" size={10} aria-hidden />
                        {note.timeLabel}
                      </SeekButton>
                    ) : (
                      <span className={TIME_CLASS}>{note.timeLabel}</span>
                    ))}
                  <p className="mt-2 rounded-xs bg-note-body px-3 py-2 text-xs leading-relaxed break-words whitespace-pre-line text-foreground">
                    {note.body}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-start justify-between gap-1">
                    <Disclosure
                      label={t('edit')}
                      about={t('editAbout', { time })}
                      className="open:w-full"
                    >
                      <ActionForm action={updateNote} hidden={values} submitLabel={t('save')}>
                        <TextAreaField
                          label={t('body')}
                          name="body"
                          maxLength={5000}
                          defaultValue={note.body}
                        />
                      </ActionForm>
                    </Disclosure>
                    <ActionButton
                      action={deleteNote}
                      values={values}
                      confirm={t('confirmDelete')}
                      variant="ghost"
                      size="sm"
                      aria-label={t('deleteNamed', { time })}
                    >
                      {t('delete')}
                    </ActionButton>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </ClientMessages>
    </section>
  )
}
