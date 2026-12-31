import { sql } from 'drizzle-orm'
import { check, index, integer, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core'
import { createdAt, id, instant, orgId } from '../columns'
import { lessons } from './content'
import { users } from './identity'

/**
 * How far one learner has got in one lesson. Unit state and course progress
 * are computed from these rows and stored nowhere.
 */
export const lessonProgress = pgTable(
  'lesson_progress',
  {
    id: id('prg'),
    orgId: orgId(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    positionSeconds: integer('position_seconds').notNull().default(0),
    completedAt: instant('completed_at'),
    updatedAt: instant('updated_at')
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    index('lesson_progress_org_id_idx').on(t.orgId),
    index('lesson_progress_lesson_id_idx').on(t.lessonId),
    uniqueIndex('lesson_progress_user_lesson_unique').on(t.userId, t.lessonId),
    check('lesson_progress_position_check', sql`${t.positionSeconds} >= 0`),
  ],
)

export const notes = pgTable(
  'notes',
  {
    id: id('note'),
    orgId: orgId(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    /** How far into the lesson's video it was written, or null for a note on the whole lesson. */
    atSeconds: integer('at_seconds'),
    body: text('body').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('notes_org_id_idx').on(t.orgId),
    index('notes_user_lesson_idx').on(t.userId, t.lessonId),
  ],
)
