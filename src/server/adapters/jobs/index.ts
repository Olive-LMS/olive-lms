import { getDb } from '@/db/client'
import type { JobQueue } from '../types'
import { createPostgresQueue } from './postgres'

/**
 * Every kind of job, and what it is told. `src/server/jobs/index.ts` says what
 * each one does, and does not compile until it covers them all.
 */
export type JobKinds = {
  sweepFiles: { courseId: string }
}

const queue = createPostgresQueue<JobKinds>(getDb)

/** This installation's job queue. */
export const getJobQueue = (): JobQueue<JobKinds> => queue
