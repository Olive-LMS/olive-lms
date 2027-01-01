/** Next calls this once, as the server starts. */
export async function register(): Promise<void> {
  // The imports stay inside the block: Next also builds this file for the edge
  // runtime, and only a block is left out of that build, with what it imports.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./server/start-request-log')

    const { getEnv } = await import('./lib/env')
    if (getEnv().JOB_WORKER === 'in-process') {
      const { startJobs } = await import('./server/jobs')
      const { stopJobsOnSignal } = await import('./server/jobs/shutdown')
      stopJobsOnSignal(startJobs())
    }
  }
}
