// @vitest-environment node
import { headers } from 'next/headers'
import { expect, it, vi } from 'vitest'
import { identify } from '@/server/request-log'
import { getAuth } from './auth'
import { getCurrentUser } from './current-user'

vi.mock('@/server/request-log', () => ({ identify: vi.fn() }))
vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }))
vi.mock('./auth', () => ({
  getAuth: vi.fn(() => ({
    api: { getSession: async () => ({ user: { id: 'usr_1', orgId: 'org_1', role: 'learner' } }) },
  })),
}))

it('asks for the request before any setting, so a build needs none', async () => {
  // What Next does to a page that asks for the request while it is being built.
  vi.mocked(headers).mockRejectedValueOnce(new Error('only when asked for'))

  await expect(getCurrentUser()).rejects.toThrow('only when asked for')
  expect(getAuth).not.toHaveBeenCalled()
})

it('names whoever is asking in the request log', async () => {
  await getCurrentUser()

  expect(identify).toHaveBeenCalledWith(expect.objectContaining({ id: 'usr_1', orgId: 'org_1' }))
})
