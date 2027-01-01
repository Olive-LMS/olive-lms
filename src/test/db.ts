import { PGlite } from '@electric-sql/pglite'
import { eq, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import type { Database } from '@/db/client'
import { loadDemo } from '@/db/demo'
import * as schema from '@/db/schema'

/**
 * Real Postgres, in this process, for tests of code that queries.
 *
 * Point the application at it, then fill it before the first test:
 *
 *     vi.mock('@/db/client', () => import('@/test/db'))
 *     beforeAll(loadDemoDatabase)
 *
 * Vitest gives each test file its own module registry, so each gets its own
 * database. The rows come from `src/fixtures/`, including whatever a file adds
 * by mocking one of those modules, and pass through the same migrations and
 * constraints a deployment has.
 */
let db: (Database & ReturnType<typeof drizzle<typeof schema>>) | undefined

export function getDb(): Database {
  if (!db) throw new Error('Call migrateDatabase or loadDemoDatabase in beforeAll first')
  return db
}

export async function migrateDatabase(): Promise<void> {
  db = drizzle(new PGlite(), { schema }) as typeof db
  await migrate(db!, { migrationsFolder: 'src/db/migrations' })
}

/**
 * Empties every table. Quicker than a new database between tests, and code
 * that holds on to its connection keeps a working one.
 */
export async function emptyDatabase(): Promise<void> {
  // Every other table reaches an institution through a reference.
  await getDb().execute(sql`truncate organizations, sign_in_attempts cascade`)
}

export async function loadDemoDatabase(): Promise<void> {
  await migrateDatabase()
  await loadDemo(getDb())
}

/** Somebody in the demo data, as a page is given them once they have signed in. */
export async function demoUser(id: string) {
  const [user] = await getDb().select().from(schema.users).where(eq(schema.users.id, id))
  return user!
}
