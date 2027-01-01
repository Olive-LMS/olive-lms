// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { startJobs } from './server/jobs'
import { stopJobsOnSignal } from './server/jobs/shutdown'
import { logRequests } from './server/request-log'
import { register } from './instrumentation'

vi.mock('./server/request-log', () => ({ logRequests: vi.fn() }))
vi.mock('./server/jobs', () => ({ startJobs: vi.fn(() => 'the running jobs') }))
vi.mock('./server/jobs/shutdown', () => ({ stopJobsOnSignal: vi.fn() }))
const worker = vi.hoisted(() => ({ is: 'in-process' }))
vi.mock('./lib/env', () => ({ getEnv: () => ({ JOB_WORKER: worker.is }) }))

beforeEach(() => void (worker.is = 'in-process'))
afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

it('starts the request log and the jobs in the Node server, and nowhere else', async () => {
  vi.stubEnv('NEXT_RUNTIME', 'edge')
  await register()
  expect(logRequests).not.toHaveBeenCalled()
  expect(startJobs).not.toHaveBeenCalled()

  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  await register()
  expect(logRequests).toHaveBeenCalledOnce()
  expect(startJobs).toHaveBeenCalledOnce()
  expect(stopJobsOnSignal).toHaveBeenCalledExactlyOnceWith('the running jobs')
})

it('leaves the jobs to a worker of their own when told to', async () => {
  worker.is = 'separate'
  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  await register()
  expect(startJobs).not.toHaveBeenCalled()
})
