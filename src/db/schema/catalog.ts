import { sql } from 'drizzle-orm'
import { check, date, index, integer, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core'
import { createdAt, id, instant, orgId } from '../columns'
import { users } from './identity'

export const terms = pgTable(
  'terms',
  {
    id: id('trm'),
    orgId: orgId(),
    name: text('name').notNull(),
    startsOn: date('starts_on', { mode: 'string' }).notNull(),
    endsOn: date('ends_on', { mode: 'string' }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('terms_org_id_idx').on(t.orgId),
    check('terms_dates_check', sql`${t.endsOn} >= ${t.startsOn}`),
  ],
)

export const courses = pgTable(
  'courses',
  {
    id: id('crs'),
    orgId: orgId(),
    termId: text('term_id')
      .notNull()
      .references(() => terms.id),
    code: text('code').notNull(),
    name: text('name').notNull(),
    tagline: text('tagline').notNull().default(''),
    /** Position in the catalog. Courses sharing one fall back to their code. */
    catalogOrder: integer('catalog_order').notNull().default(0),
    /** Null while a course is a draft, which only the people teaching it can see. */
    publishedAt: instant('published_at'),
    createdAt: createdAt(),
  },
  (t) => [
    index('courses_org_id_idx').on(t.orgId),
    uniqueIndex('courses_term_code_unique').on(t.termId, t.code),
  ],
)

export const enrollments = pgTable(
  'enrollments',
  {
    id: id('enr'),
    orgId: orgId(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['student', 'ta', 'instructor'] })
      .notNull()
      .default('student'),
    enrolledAt: instant('enrolled_at')
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    index('enrollments_org_id_idx').on(t.orgId),
    index('enrollments_course_id_idx').on(t.courseId),
    uniqueIndex('enrollments_user_course_unique').on(t.userId, t.courseId),
    check('enrollments_role_check', sql`${t.role} in ('student', 'ta', 'instructor')`),
  ],
)
