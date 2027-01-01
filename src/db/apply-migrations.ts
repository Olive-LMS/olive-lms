import { readFileSync } from 'node:fs'
import { DrizzleQueryError } from 'drizzle-orm/errors'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { describeMismatch, getMigrationState } from './migration-state'

/**
 * Applies the migrations in `migrationsFolder` that the database is missing.
 * Refuses, and changes nothing, when the database has one the folder does not.
 * The message of what it throws is what Postgres said, and which migration and
 * statement it said it about.
 */
export async function applyMigrations(url: string, migrationsFolder: string): Promise<void> {
  const client = postgres(url, { max: 1, onnotice: () => {} })
  // The timestamp of the last migration this run has recorded as done.
  let recorded = 0
  const db = drizzle(client, {
    logger: {
      logQuery(query, params) {
        if (query.startsWith('insert into "drizzle"."__drizzle_migrations"')) {
          recorded = Number(params[1])
        }
      },
    },
  })

  try {
    const state = await getMigrationState(db, readJournal(migrationsFolder))
    if (state.unknown > 0) throw new Error(describeMismatch(state)!)
    await migrate(db, { migrationsFolder })
  } catch (error) {
    if (!(error instanceof DrizzleQueryError)) throw error

    // The one that failed comes after every migration recorded by this run,
    // rolled back or not, and every one the database already had.
    const done = Math.max(recorded, await lastApplied(client))
    const migrations = readMigrationFiles({ migrationsFolder })
    const index = migrations.findIndex(({ folderMillis }) => folderMillis > done)
    // Creating Drizzle's own table can fail too, and that is no migration's.
    const name = migrations[index]?.sql.includes(error.query)
      ? readJournal(migrationsFolder)[index]?.tag
      : undefined

    throw new Error(describeFailure(error, name), { cause: error })
  } finally {
    await client.end()
  }
}

async function lastApplied(client: postgres.Sql): Promise<number> {
  try {
    const [row] = await client`select max(created_at) as at from drizzle.__drizzle_migrations`
    return Number(row?.at ?? 0)
  } catch {
    // No table yet, or no connection: nothing is known to be applied.
    return 0
  }
}

function readJournal(migrationsFolder: string): Array<{ tag: string; when: number }> {
  return JSON.parse(readFileSync(`${migrationsFolder}/meta/_journal.json`, 'utf8')).entries
}

function describeFailure({ cause, query }: DrizzleQueryError, migration?: string): string {
  const { message, code, detail, hint, where } = (cause ?? {}) as Partial<postgres.PostgresError>
  return [
    migration ? `Migration ${migration} failed.` : 'Migrating failed.',
    // A refused connection can carry a code and an empty message.
    message || code,
    code && `Code: ${code}`,
    detail && `Detail: ${detail}`,
    hint && `Hint: ${hint}`,
    where && `Where: ${where}`,
    `Statement: ${query.trim()}`,
  ]
    .filter(Boolean)
    .join('\n')
}
