// @vitest-environment node
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { organizations } from '@/db/schema'
import { getDb, loadDemoDatabase } from '@/test/db'
import { currentInstitution } from './institution'

const who = vi.hoisted(() => ({ orgId: null as string | null, error: null as Error | null }))
vi.mock('@/db/client', () => import('@/test/db'))
vi.mock('@/server/auth/current-user', () => ({
  getCurrentUser: async () => {
    if (who.error) throw who.error
    return who.orgId && { orgId: who.orgId }
  },
}))

beforeEach(async () => {
  Object.assign(who, { orgId: null, error: null })
  await loadDemoDatabase()
})

const ENGLISH = { locale: 'en', timeZone: 'UTC' }

describe('the institution a request is for', () => {
  it('is that of whoever is signed in', async () => {
    const [org] = await getDb().select().from(organizations)
    const theirs = { locale: 'ar-AE', timeZone: 'Asia/Dubai' }
    await getDb().update(organizations).set(theirs).where(eq(organizations.id, org!.id))
    who.orgId = org!.id
    expect(await currentInstitution()).toEqual(theirs)
  })

  it('is unknown before anyone signs in', async () => {
    expect(await currentInstitution()).toEqual(ENGLISH)
  })

  it('is passed over when it cannot be asked for, so an error page can be drawn', async () => {
    who.error = new Error('connection refused')
    expect(await currentInstitution()).toEqual(ENGLISH)
  })
})
