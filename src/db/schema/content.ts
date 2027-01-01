import { sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import type { LessonBlockContent } from '@/fixtures/types'
import { createdAt, id, instant, orgId } from '../columns'
import { courses } from './catalog'
import { files } from './files'

/**
 * A unit's release rule is three columns rather than one JSON value so that
 * the unit it waits for is a real foreign key: `deriveUnitStates` throws on a
 * rule naming a unit that does not exist.
 */
export const units = pgTable(
  'units',
  {
    id: id('unit'),
    orgId: orgId(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    ordinal: integer('ordinal').notNull(),
    title: text('title').notNull(),
    releaseKind: text('release_kind', { enum: ['immediate', 'afterUnit', 'onDate'] })
      .notNull()
      .default('immediate'),
    releaseAfterUnitId: text('release_after_unit_id').references((): AnyPgColumn => units.id),
    releaseAt: instant('release_at'),
    createdAt: createdAt(),
  },
  (t) => [
    index('units_org_id_idx').on(t.orgId),
    index('units_course_id_idx').on(t.courseId),
    check(
      'units_release_check',
      sql`${t.releaseKind} in ('immediate', 'afterUnit', 'onDate')
        and (${t.releaseKind} = 'afterUnit') = (${t.releaseAfterUnitId} is not null)
        and (${t.releaseKind} = 'onDate') = (${t.releaseAt} is not null)`,
    ),
  ],
)

export const lessons = pgTable(
  'lessons',
  {
    id: id('lsn'),
    orgId: orgId(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'cascade' }),
    ordinal: integer('ordinal').notNull(),
    title: text('title').notNull(),
    subtitle: text('subtitle').notNull().default(''),
    kind: text('kind', { enum: ['video', 'reading', 'practice', 'quiz'] }).notNull(),
    durationSeconds: integer('duration_seconds').notNull().default(0),
    /** Optional material does not count toward course progress. */
    required: boolean('required').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    index('lessons_org_id_idx').on(t.orgId),
    index('lessons_unit_id_idx').on(t.unitId),
    check('lessons_kind_check', sql`${t.kind} in ('video', 'reading', 'practice', 'quiz')`),
    check('lessons_duration_check', sql`${t.durationSeconds} >= 0`),
  ],
)

/**
 * What a lesson is made of, in order. `data` is checked where it is written,
 * by `readBlock` in `src/server/operations/material.ts`.
 *
 * A lesson has one video at most, because a transcript, a note's timestamp and
 * the place a student got to are all a number of seconds into _the_ video.
 */
export const lessonBlocks = pgTable(
  'lesson_blocks',
  {
    id: id('blk'),
    orgId: orgId(),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    ordinal: integer('ordinal').notNull(),
    kind: text('kind', { enum: ['text', 'video', 'embed', 'image', 'file'] }).notNull(),
    data: jsonb('data').$type<LessonBlockContent['data']>().notNull(),
    /** A column and not part of `data`, so that it is a real reference. */
    fileId: text('file_id')
      .unique()
      .references(() => files.id, { onDelete: 'cascade' }),
    /** Goes up by one on every edit, so an edit to an older copy can be told apart. */
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [
    index('lesson_blocks_org_id_idx').on(t.orgId),
    index('lesson_blocks_lesson_id_idx').on(t.lessonId),
    uniqueIndex('lesson_blocks_one_video_unique')
      .on(t.lessonId)
      .where(sql`${t.kind} = 'video'`),
    check(
      'lesson_blocks_kind_check',
      sql`${t.kind} in ('text', 'video', 'embed', 'image', 'file')`,
    ),
    check(
      'lesson_blocks_file_check',
      sql`(${t.kind} in ('image', 'file')) = (${t.fileId} is not null)`,
    ),
  ],
)

export const transcriptCues = pgTable(
  'transcript_cues',
  {
    id: id('cue'),
    orgId: orgId(),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    atSeconds: integer('at_seconds').notNull(),
    text: text('text').notNull(),
  },
  (t) => [
    index('transcript_cues_org_id_idx').on(t.orgId),
    index('transcript_cues_lesson_id_idx').on(t.lessonId),
  ],
)
