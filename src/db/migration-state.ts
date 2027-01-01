import { bigint, pgSchema } from 'drizzle-orm/pg-core'
import type { Database } from './client'
import { isMissingTable } from './errors'
import journal from './migrations/meta/_journal.json'

/** What Drizzle keeps for each migration it has applied. `created_at` is the `when` of its journal. */
const applied = pgSchema('drizzle').table('__drizzle_migrations', {
  when: bigint('created_at', { mode: 'number' }),
})

export interface MigrationState {
  /** The migrations the code has and the database lacks, oldest first. */
  pending: string[]
  /** How many the database has and the code does not know: a newer release put them there. */
  unknown: number
}

/**
 * Compares the migrations the code was built with and those the database has.
 * One query, which reads Drizzle's own table and no institution's rows.
 */
export async function getMigrationState(
  db: Pick<Database, 'select'>,
  known: Array<{ tag: string; when: number }> = journal.entries,
): Promise<MigrationState> {
  const rows = await db
    .select()
    .from(applied)
    .catch((error: unknown) => {
      // Nothing has ever been applied to this database.
      if (isMissingTable(error)) return []
      throw error
    })
  const inCode = new Set(known.map(({ when }) => when))
  const inDatabase = new Set(rows.map(({ when }) => when))
  return {
    pending: known.filter(({ when }) => !inDatabase.has(when)).map(({ tag }) => tag),
    unknown: rows.filter(({ when }) => when !== null && !inCode.has(when)).length,
  }
}

/** What is wrong and what to do about it, or null when the code and the database match. */
export function describeMismatch({ pending, unknown }: MigrationState): string | null {
  const count = (n: number) => `${n} migration${n === 1 ? '' : 's'}`
  if (unknown > 0) {
    return `The database has ${count(unknown)} that this release does not know, so a newer release has migrated it. Run that release, or a later one.`
  }
  if (pending.length > 0) {
    return `The database is missing ${count(pending.length)}, starting with ${pending[0]}. Run \`migrate\`, then start the server again.`
  }
  return null
}
