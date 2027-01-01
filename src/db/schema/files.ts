import { sql } from 'drizzle-orm'
import { bigint, check, index, pgTable, text } from 'drizzle-orm/pg-core'
import { createdAt, id, orgId } from '../columns'
import { courses } from './catalog'
import { users } from './identity'

/**
 * An uploaded file. Its bytes are in storage under its id.
 *
 * It belongs to a course, a person or the institution, and `owner_kind` says
 * which. A course is named in `course_id` and a person in `person_id`; the
 * institution is already in `org_id`. Who may read a file follows from this, in
 * `readableFile`.
 *
 * A file arrives before the form it is part of is sent, so for a while it is
 * part of nothing. `sweepFiles` removes the ones nothing ever claimed.
 */
export const files = pgTable(
  'files',
  {
    id: id('file'),
    orgId: orgId(),
    ownerKind: text('owner_kind', { enum: ['course', 'person', 'institution'] })
      .notNull()
      .default('course'),
    courseId: text('course_id').references(() => courses.id, { onDelete: 'cascade' }),
    /** Whose it is, which need not be who uploaded it. */
    personId: text('person_id').references(() => users.id, { onDelete: 'cascade' }),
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
    index('files_person_id_idx').on(t.personId),
    index('files_uploaded_by_idx').on(t.uploadedBy),
    check(
      'files_owner_check',
      sql`${t.ownerKind} in ('course', 'person', 'institution')
        and (${t.ownerKind} = 'course') = (${t.courseId} is not null)
        and (${t.ownerKind} = 'person') = (${t.personId} is not null)`,
    ),
    check('files_size_check', sql`${t.size} > 0`),
  ],
)
