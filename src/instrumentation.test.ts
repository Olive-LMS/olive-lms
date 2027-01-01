// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import { logRequests } from './server/request-log'
import { register } from './instrumentation'

vi.mock('./server/request-log', () => ({ logRequests: vi.fn() }))

afterEach(() => vi.unstubAllEnvs())

it('starts the request log in the Node server, and nowhere else', async () => {
  vi.stubEnv('NEXT_RUNTIME', 'edge')
  await register()
  expect(logRequests).not.toHaveBeenCalled()

  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  await register()
  expect(logRequests).toHaveBeenCalledOnce()
})
