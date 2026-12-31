import { sql } from 'drizzle-orm'
import { bigint, check, index, pgTable, text } from 'drizzle-orm/pg-core'
import { createdAt, id, orgId } from '../columns'
import { courses } from './catalog'
import { users } from './identity'

/**
 * An uploaded file. Its bytes are in storage under its id.
 *
 * A file arrives before the form it is part of is sent, so for a while it
 * belongs to nothing. `sweepFiles` removes the ones nothing ever claimed.
 */
export const files = pgTable(
  'files',
  {
    id: id('file'),
    orgId: orgId(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    uploadedBy: text('uploaded_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    contentType: text('content_type').notNull(),
    size: bigint('size', { mode: 'number' }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('files_org_id_idx').on(t.orgId),
    index('files_course_id_idx').on(t.courseId),
    index('files_uploaded_by_idx').on(t.uploadedBy),
    check('files_size_check', sql`${t.size} > 0`),
  ],
)
