import { existsSync } from 'node:fs'
import { applyMigrations } from './apply-migrations'

/** `pnpm db:migrate`. A folder of migrations can be named in place of the repository's. */
async function main(): Promise<void> {
  // Like `drizzle-kit`, and unlike a bare script, read `.env` when there is one.
  if (existsSync('.env')) process.loadEnvFile('.env')
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')

  await applyMigrations(url, process.argv[2] ?? 'src/db/migrations')
  console.log('The database is up to date.')
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
