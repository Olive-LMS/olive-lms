import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

/**
 * The tenant root. Olive ships single-institution, so exactly one row exists
 * in a normal deployment — but every tenant-scoped table carries `orgId`
 * from the first migration, because adding it later would mean rewriting
 * every query, index, and policy check in the codebase.
 */
export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  /** An IANA name, such as `Asia/Dubai`. */
  timeZone: text('time_zone').notNull().default('UTC'),
  /** A BCP 47 language tag, such as `en-GB`. */
  locale: text('locale').notNull().default('en'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export type Organization = typeof organizations.$inferSelect
export type NewOrganization = typeof organizations.$inferInsert
