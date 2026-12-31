import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import type { GradingScheme, RichText } from '../../fixtures/types'
import { createdAt, id, instant, orgId } from '../columns'
import { courses } from './catalog'
import { files } from './files'
import { users } from './identity'

export const gradingSchemes = pgTable(
  'grading_schemes',
  {
    id: id('gsc'),
    orgId: orgId(),
    name: text('name').notNull(),
    /** High to low. Read and written whole, so it is one value rather than a table. */
    bands: jsonb('bands').$type<GradingScheme['bands']>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('grading_schemes_org_id_idx').on(t.orgId)],
)

export const gradeCategories = pgTable(
  'grade_categories',
  {
    id: id('gcat'),
    orgId: orgId(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    weight: doublePrecision('weight').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('grade_categories_org_id_idx').on(t.orgId),
    index('grade_categories_course_id_idx').on(t.courseId),
    check('grade_categories_weight_check', sql`${t.weight} >= 0`),
  ],
)

export const gradeItems = pgTable(
  'grade_items',
  {
    id: id('gitm'),
    orgId: orgId(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    categoryId: text('category_id')
      .notNull()
      .references(() => gradeCategories.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    pointsPossible: doublePrecision('points_possible').notNull(),
    dueAt: instant('due_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('grade_items_org_id_idx').on(t.orgId),
    index('grade_items_course_id_idx').on(t.courseId),
    index('grade_items_category_id_idx').on(t.categoryId),
    check('grade_items_points_check', sql`${t.pointsPossible} >= 0`),
  ],
)

export const grades = pgTable(
  'grades',
  {
    id: id('grd'),
    orgId: orgId(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    gradeItemId: text('grade_item_id')
      .notNull()
      .references(() => gradeItems.id, { onDelete: 'cascade' }),
    points: doublePrecision('points').notNull(),
    feedback: text('feedback').notNull().default(''),
    gradedAt: instant('graded_at')
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    index('grades_org_id_idx').on(t.orgId),
    index('grades_grade_item_id_idx').on(t.gradeItemId),
    uniqueIndex('grades_user_item_unique').on(t.userId, t.gradeItemId),
  ],
)

/**
 * What makes a graded item something students hand in. An item without a row
 * here is only marked, like an exam sat in a room.
 */
export const assignments = pgTable(
  'assignments',
  {
    gradeItemId: text('grade_item_id')
      .primaryKey()
      .references(() => gradeItems.id, { onDelete: 'cascade' }),
    orgId: orgId(),
    instructions: jsonb('instructions').$type<RichText>(),
    acceptsText: boolean('accepts_text').notNull(),
    acceptsLink: boolean('accepts_link').notNull(),
    acceptsFiles: boolean('accepts_files').notNull(),
    /** What happens to work after the item's due date. */
    latePolicy: text('late_policy', { enum: ['refuse', 'until', 'accept'] }).notNull(),
    lateUntil: instant('late_until'),
    /** Null when a student may hand in as often as they like. */
    maxAttempts: integer('max_attempts'),
    createdAt: createdAt(),
  },
  (t) => [
    index('assignments_org_id_idx').on(t.orgId),
    check(
      'assignments_accepts_check',
      sql`${t.acceptsText} or ${t.acceptsLink} or ${t.acceptsFiles}`,
    ),
    check(
      'assignments_late_check',
      sql`${t.latePolicy} in ('refuse', 'until', 'accept')
        and (${t.latePolicy} = 'until') = (${t.lateUntil} is not null)`,
    ),
    check('assignments_attempts_check', sql`${t.maxAttempts} > 0`),
  ],
)

/**
 * One hand-in. Never edited: handing in again adds another, so what was
 * handed in, and when, stays on record. Whether it was late is worked out
 * from the due date and not stored, because the due date can change.
 */
export const submissions = pgTable(
  'submissions',
  {
    id: id('sub'),
    orgId: orgId(),
    gradeItemId: text('grade_item_id')
      .notNull()
      .references(() => assignments.gradeItemId, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    attempt: integer('attempt').notNull(),
    body: jsonb('body').$type<RichText>(),
    link: text('link'),
    submittedAt: instant('submitted_at').notNull(),
  },
  (t) => [
    index('submissions_org_id_idx').on(t.orgId),
    index('submissions_user_id_idx').on(t.userId),
    uniqueIndex('submissions_item_user_attempt_unique').on(t.gradeItemId, t.userId, t.attempt),
    check('submissions_attempt_check', sql`${t.attempt} > 0`),
  ],
)

export const submissionFiles = pgTable(
  'submission_files',
  {
    /** The key, so a file belongs to one hand-in. */
    fileId: text('file_id')
      .primaryKey()
      .references(() => files.id, { onDelete: 'cascade' }),
    orgId: orgId(),
    submissionId: text('submission_id')
      .notNull()
      .references(() => submissions.id, { onDelete: 'cascade' }),
  },
  (t) => [
    index('submission_files_org_id_idx').on(t.orgId),
    index('submission_files_submission_id_idx').on(t.submissionId),
  ],
)
