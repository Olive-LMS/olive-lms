import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { describeMismatch, getMigrationState } from './migration-state'

/**
 * Loaded before the server in the production image. Node waits for it, so the
 * port opens only if the database has exactly the migrations the image has.
 */
async function findProblem(): Promise<string | null> {
  const url = process.env.DATABASE_URL
  if (!url) return 'DATABASE_URL is not set'

  const client = postgres(url, { max: 1 })
  try {
    return describeMismatch(await getMigrationState(drizzle(client)))
  } finally {
    await client.end()
  }
}

const problem = await findProblem().catch((error: unknown) => {
  // Drizzle's message is the query. What went wrong is in its cause, which for
  // a refused connection can have a code and no message.
  const { message, code } = ((error as Error).cause ?? error) as { message: string; code?: string }
  return `The database could not be checked: ${message || code}`
})
if (problem) {
  console.error(`Olive did not start. ${problem}`)
  process.exit(1)
}
