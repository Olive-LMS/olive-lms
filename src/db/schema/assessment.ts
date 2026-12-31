import { sql } from 'drizzle-orm'
import {
  check,
  doublePrecision,
  index,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import type { GradingScheme } from '../../fixtures/types'
import { createdAt, id, instant, orgId } from '../columns'
import { courses } from './catalog'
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
