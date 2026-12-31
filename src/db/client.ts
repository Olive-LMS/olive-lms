import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { getEnv } from '@/lib/env'
import * as schema from './schema'

/** Any Postgres connection carrying Olive's schema, a transaction included. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>

// Held on `globalThis` because the development server re-evaluates modules on
// every edit, and a pool per evaluation exhausts Postgres's connections.
const holder = globalThis as typeof globalThis & { __oliveDb?: Database }

/**
 * The application's database. Connects on first call rather than on import,
 * so a module that merely imports a query needs no environment.
 */
export function getDb(): Database {
  holder.__oliveDb ??= drizzle(postgres(getEnv().DATABASE_URL, { max: 10 }), { schema })
  return holder.__oliveDb
}
