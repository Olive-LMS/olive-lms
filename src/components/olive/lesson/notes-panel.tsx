import { Icon } from '@/components/olive/icon'
import type { NoteView } from '@/server/queries/lesson'

/**
 * The learner's own notes against this lesson, read-only.
 *
 * The source design's notes panel carries an "Add note" button in its
 * header and an "Edit note" / "Delete note" pair on every row, none of them
 * wired to anything in the source mock. Nothing here can persist a note yet
 * — there is no mutation behind `getLesson`, only a read — so reproducing
 * those controls would mean shipping buttons that accept a learner's typed
 * input and silently drop it on the floor. That is worse than not offering
 * the control at all: a missing "Add note" button is a feature a learner
 * has not been promised yet; a present one that discards what they typed is
 * a broken promise. This panel renders only what `getLesson` actually
 * returns, and stays this way until a note can actually be saved.
 */
export function NotesPanel({ notes }: { notes: readonly NoteView[] }) {
  return (
    <div className="rounded-lg bg-note-surface p-4 pb-3 shadow-card-lg">
      <h2 className="mb-3 text-sm font-bold text-foreground">My notes</h2>

      {notes.length === 0 ? (
        <p className="text-xs text-muted-foreground-subtle">No notes on this lesson yet.</p>
      ) : (
        <ul role="list" className="flex flex-col gap-3.5">
          {notes.map((note) => (
            <li key={note.id}>
              <span className="inline-flex items-center gap-1.5 border-b border-dashed border-olive-mint pb-0.5 text-xs font-bold text-primary-strong">
                <Icon name="video" size={10} aria-hidden />
                {note.timeLabel}
              </span>
              <p className="mt-2 rounded-xs bg-note-body px-3 py-2 text-xs leading-relaxed text-foreground">
                {note.body}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
