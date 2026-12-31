import { existsSync } from 'node:fs'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { users } from '@/fixtures/users'
import { clearDemo, DEMO_PASSWORD, loadDemo } from './demo'
import * as schema from './schema'

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]']

/**
 * Loads the demo institution, replacing an earlier copy of it.
 *
 * Every demo account, the administrator included, has a password printed in
 * this repository. So the command only runs against a database on this
 * machine unless `--allow-remote` says otherwise.
 */
async function main(): Promise<void> {
  // Like `drizzle-kit`, and unlike a bare script, read `.env` when there is one.
  if (existsSync('.env')) process.loadEnvFile('.env')
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')

  const { hostname, pathname } = new URL(url)
  if (!LOCAL_HOSTS.includes(hostname) && !process.argv.includes('--allow-remote')) {
    throw new Error(
      `Refusing to load demo accounts with a public password into ${hostname}. ` +
        'Pass --allow-remote if that is what you want.',
    )
  }

  const client = postgres(url, { max: 1 })
  try {
    const db = drizzle(client, { schema })
    await clearDemo(db)
    await loadDemo(db, {
      now: process.env.OLIVE_NOW ?? new Date().toISOString(),
      password: DEMO_PASSWORD,
    })
  } finally {
    await client.end()
  }

  console.log(`Demo data loaded into ${pathname.slice(1)}. Sign in with ${DEMO_PASSWORD} as:`)
  for (const user of users) console.log(`  ${user.email}  (${user.role})`)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
