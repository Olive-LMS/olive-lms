import { getJobQueue, type JobKinds } from '@/server/adapters/jobs'
import type { JobHandler, RunningJobs } from '@/server/adapters/types'
import { currentNow } from '@/server/clock'
import { sweepFiles } from '@/server/files/files'

/** What each kind of job does. */
const HANDLERS: { [Kind in keyof JobKinds]: JobHandler<JobKinds[Kind]> } = {
  sweepFiles: (actor, { courseId }) => sweepFiles(actor, courseId),
}

/** Runs the jobs of every institution in this process, each as whoever it is for. */
export const startJobs = (): RunningJobs => getJobQueue().start(HANDLERS, currentNow)
