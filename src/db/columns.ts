import { sql } from 'drizzle-orm'
import { customType, text, uuid } from 'drizzle-orm/pg-core'
import { newId } from '../lib/id'
import { organizations } from './schema/organizations'

/**
 * An instant, stored as `timestamptz` and read back as the ISO string
 * `Date.prototype.toISOString` writes.
 *
 * The derivation layer takes ISO strings and slices calendar days out of
 * them. Postgres renders the same instant as `2026-05-20 10:00:00+00`, in
 * whatever zone the connection is set to, so a raw driver string would put an
 * event on a different day depending on a server setting. Normalising here
 * means no query has to remember to.
 */
export const instant = customType<{ data: string; driverData: string }>({
  dataType: () => 'timestamp with time zone',
  fromDriver: (value) => new Date(value).toISOString(),
})

export const createdAt = () =>
  instant('created_at')
    .notNull()
    .default(sql`now()`)

/** A text primary key such as `crs_3f…`, generated when a row supplies none. */
export const id = (prefix: string) =>
  text('id')
    .primaryKey()
    .$defaultFn(() => newId(prefix))

/** The tenant column every institution-owned table carries. */
export const orgId = () =>
  uuid('org_id')
    .notNull()
    .references(() => organizations.id, { onDelete: 'cascade' })
