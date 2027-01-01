import { existsSync } from 'node:fs'
import { getEnv } from '@/lib/env'
import { startJobs } from '@/server/jobs'
import { stopJobsOnSignal } from '@/server/jobs/shutdown'

/**
 * `pnpm worker`: runs jobs, and answers no requests. `pnpm build` writes it, with
 * everything it imports, to one file beside the web server it was built with.
 */

// Like `next start`, and unlike a bare script, read `.env` when there is one.
if (existsSync('.env')) process.loadEnvFile('.env')
// Now, rather than at the first job, so that a wrong setting ends the process.
getEnv()

stopJobsOnSignal(startJobs())
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => process.exit(0))
console.log('Running jobs')
