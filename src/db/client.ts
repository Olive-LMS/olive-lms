import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { getEnv } from '@/lib/env'
import * as schema from './schema'

// getEnv(), not a bare `env` import — configuration resolves lazily on first
// call, so importing this module cannot throw in a context with no
// environment set (tests, tooling, build-time analysis).
const client = postgres(getEnv().DATABASE_URL, { max: 10 })

export const db = drizzle(client, { schema })
export type Database = typeof db
