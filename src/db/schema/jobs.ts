import { sql } from 'drizzle-orm'
import { index, integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import { createdAt, id, instant, orgId } from '../columns'
import { users } from './identity'

/**
 * Work to do after the change that asked for it has been saved. A row is added
 * in that change's own transaction and deleted once the work is done, so what
 * is here is waiting, running, or given up on.
 */
export const jobs = pgTable(
  'jobs',
  {
    id: id('job'),
    orgId: orgId(),
    /** Whoever it is done as. What they may do is looked up when it runs. */
    actorId: text('actor_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    input: jsonb('input').$type<object>().notNull(),
    /**
     * When it may next be taken. Taking it moves this on, and so does running
     * it, so one whose process died comes round again by itself.
     */
    dueAt: instant('due_at')
      .notNull()
      .default(sql`now()`),
    /** How often it has been taken. Also tells one taking of it from the next. */
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    /** When it was given up on. Nothing takes it after that. */
    failedAt: instant('failed_at'),
    createdAt: createdAt(),
  },
  (t) => [
    index('jobs_org_id_idx').on(t.orgId),
    index('jobs_actor_id_idx').on(t.actorId),
    index('jobs_due_at_idx')
      .on(t.dueAt, t.id)
      .where(sql`${t.failedAt} is null`),
  ],
)
