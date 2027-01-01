import { sql } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { describeMismatch, getMigrationState } from '@/db/migration-state'
import { getStorage } from '@/server/adapters/storage'

/** The fixed codes a failed check is named by. */
export type Check = 'database' | 'storage' | 'migrations'

/** How long each check is given. */
export const CHECK_TIMEOUT_MS = 2000

/**
 * Whether `check` answers yes in time. What went wrong is dropped here: an
 * error can name a host or quote a connection string.
 */
async function passes(check: () => Promise<boolean>): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<false>((done) => {
    timer = setTimeout(done, CHECK_TIMEOUT_MS, false)
  })
  try {
    return await Promise.race([check(), late])
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

/** Migrations are looked at only in a database that answers. */
async function checkDatabase(): Promise<Check[]> {
  const answers = await passes(async () => {
    await getDb().execute(sql`select 1`)
    return true
  })
  if (!answers) return ['database']
  const match = await passes(
    async () => describeMismatch(await getMigrationState(getDb())) === null,
  )
  return match ? [] : ['migrations']
}

/** Writes a file of its own and deletes it, through whichever driver is configured. */
async function checkStorage(): Promise<Check[]> {
  const writes = await passes(async () => {
    const storage = getStorage()
    // A name of its own, so servers that share storage do not delete each other's.
    const key = `health_${crypto.randomUUID()}`
    await storage.put(key, new Blob(['ok']).stream(), 2, 'text/plain')
    await storage.delete(key)
    return true
  })
  return writes ? [] : ['storage']
}

let running: Promise<Check[]> | undefined

/**
 * The checks that fail, which is none when the server is ready. Requests that
 * arrive while the checks run share their answer, so asking often does not
 * multiply the work.
 */
export function checkReadiness(): Promise<Check[]> {
  running ??= Promise.all([checkDatabase(), checkStorage()])
    .then(([database, storage]) => [...database, ...storage])
    .finally(() => {
      running = undefined
    })
  return running
}
