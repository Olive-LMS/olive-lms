import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { accounts, gradingSchemes, organizations, users } from '@/db/schema'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { createInstitution, needsSetup, setupGate, tokenMatches } from './setup'

vi.mock('@/db/client', () => import('@/test/db'))
beforeAll(migrateDatabase)
beforeEach(emptyDatabase)

const input = {
  institution: 'Olive College',
  timeZone: 'Asia/Dubai',
  locale: 'ar-AE',
  name: 'Ada Lovelace',
  email: 'Ada@Olive.test',
  password: 'correct-horse-battery',
}

describe('createInstitution', () => {
  it('creates an administrator who holds the institution and its letter scale', async () => {
    expect(await needsSetup()).toBe(true)
    expect(await createInstitution(input)).toBe(true)
    expect(await needsSetup()).toBe(false)

    const [org] = await getDb().select().from(organizations)
    const [user] = await getDb().select().from(users)
    const [account] = await getDb().select().from(accounts)
    expect(org).toMatchObject({
      name: 'Olive College',
      slug: 'olive-college',
      timeZone: 'Asia/Dubai',
      locale: 'ar-AE',
    })
    expect(user).toMatchObject({
      orgId: org!.id,
      role: 'admin',
      initials: 'AL',
      email: 'ada@olive.test',
    })
    expect(account).toMatchObject({ userId: user!.id, providerId: 'credential' })
    expect(account!.password).not.toContain(input.password)
    expect(await getDb().$count(gradingSchemes)).toBe(1)
  })

  it('changes nothing once anyone has an account', async () => {
    await createInstitution(input)
    expect(await createInstitution({ ...input, email: 'eve@olive.test' })).toBe(false)
    expect(await getDb().$count(users)).toBe(1)
    expect(await getDb().$count(organizations)).toBe(1)
  })
})

describe('setupGate', () => {
  it('needs a token in production and honours one anywhere', () => {
    expect(setupGate({ NODE_ENV: 'production' })).toBe('blocked')
    expect(setupGate({ NODE_ENV: 'production', SETUP_TOKEN: 'x' })).toBe('token')
    expect(setupGate({ NODE_ENV: 'development' })).toBe('open')
    expect(setupGate({ NODE_ENV: 'development', SETUP_TOKEN: 'x' })).toBe('token')
  })
})

describe('tokenMatches', () => {
  it('accepts only the exact token', () => {
    expect(tokenMatches('a-long-setup-token', 'a-long-setup-token')).toBe(true)
    expect(tokenMatches('a-long-setup-toke', 'a-long-setup-token')).toBe(false)
    expect(tokenMatches('', 'a-long-setup-token')).toBe(false)
  })
})
