import type { RunningJobs } from '@/server/adapters/types'

/** Docker kills a container ten seconds after asking it to stop. */
const GRACE_MS = 8_000

/**
 * Stops taking jobs when the process is told to end, and keeps it alive until
 * those it has are finished or given back.
 *
 * `next start` calls `process.exit` as soon as its last response has been sent,
 * and offers nothing to wait on, so the call itself is what waits.
 */
export function stopJobsOnSignal(jobs: RunningJobs): void {
  const stop = () => {
    process.off('SIGTERM', stop)
    process.off('SIGINT', stop)
    const stopped = jobs
      .stop(GRACE_MS)
      .catch((error) => console.error('Running jobs could not be given back', error))
    const exit = process.exit
    process.exit = ((code) => void stopped.then(() => exit(code))) as typeof process.exit
  }
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
}
