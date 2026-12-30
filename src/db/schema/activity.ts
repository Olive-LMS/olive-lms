import { sql } from 'drizzle-orm'
import { check, index, pgTable, text } from 'drizzle-orm/pg-core'
import { id, instant, orgId } from '../columns'
import { courses } from './catalog'
import { lessons, units } from './content'
import { users } from './identity'

export const calendarEvents = pgTable(
  'calendar_events',
  {
    id: id('cal'),
    orgId: orgId(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    unitId: text('unit_id').references(() => units.id, { onDelete: 'cascade' }),
    lessonId: text('lesson_id').references(() => lessons.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['lecture', 'lab', 'exam', 'assignment-due'] }).notNull(),
    title: text('title').notNull(),
    startsAt: instant('starts_at').notNull(),
    endsAt: instant('ends_at').notNull(),
  },
  (t) => [
    index('calendar_events_org_id_idx').on(t.orgId),
    index('calendar_events_course_starts_idx').on(t.courseId, t.startsAt),
    check(
      'calendar_events_kind_check',
      sql`${t.kind} in ('lecture', 'lab', 'exam', 'assignment-due')`,
    ),
    check('calendar_events_span_check', sql`${t.endsAt} >= ${t.startsAt}`),
  ],
)

export const activityEvents = pgTable(
  'activity_events',
  {
    id: id('act'),
    orgId: orgId(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    courseId: text('course_id').references(() => courses.id, { onDelete: 'cascade' }),
    actorId: text('actor_id').references(() => users.id, { onDelete: 'set null' }),
    kind: text('kind', { enum: ['cohort', 'feedback', 'overdue', 'teamwork'] }).notNull(),
    body: text('body').notNull(),
    occurredAt: instant('occurred_at').notNull(),
  },
  (t) => [
    index('activity_events_org_id_idx').on(t.orgId),
    index('activity_events_user_occurred_idx').on(t.userId, t.occurredAt),
    check(
      'activity_events_kind_check',
      sql`${t.kind} in ('cohort', 'feedback', 'overdue', 'teamwork')`,
    ),
  ],
)

export const notifications = pgTable(
  'notifications',
  {
    id: id('ntf'),
    orgId: orgId(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['due', 'lesson', 'grade', 'message'] }).notNull(),
    body: text('body').notNull(),
    href: text('href').notNull(),
    occurredAt: instant('occurred_at').notNull(),
    /** Null until read. "Unread" is derived from this, never stored alongside it. */
    readAt: instant('read_at'),
  },
  (t) => [
    index('notifications_org_id_idx').on(t.orgId),
    index('notifications_user_occurred_idx').on(t.userId, t.occurredAt),
    check('notifications_kind_check', sql`${t.kind} in ('due', 'lesson', 'grade', 'message')`),
  ],
)
