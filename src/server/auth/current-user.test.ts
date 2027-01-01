// @vitest-environment node
import { expect, it, vi } from 'vitest'
import { identify } from '@/server/request-log'
import { getCurrentUser } from './current-user'

vi.mock('@/server/request-log', () => ({ identify: vi.fn() }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('./auth', () => ({
  getAuth: () => ({
    api: { getSession: async () => ({ user: { id: 'usr_1', orgId: 'org_1', role: 'learner' } }) },
  }),
}))

it('names whoever is asking in the request log', async () => {
  await getCurrentUser()

  expect(identify).toHaveBeenCalledWith(expect.objectContaining({ id: 'usr_1', orgId: 'org_1' }))
})
