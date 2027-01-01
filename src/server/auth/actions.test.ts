// @vitest-environment node
import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_PASSWORD, loadDemo } from '@/db/demo'
import { organizations, sessions, users } from '@/db/schema'
import type { AccountStatus } from '@/lib/account-status'
import { deactivateAccount, reactivateAccount } from '@/server/operations/accounts'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import * as actions from './actions'
import { getAuth } from './auth'
import * as current from './current-user'
import { allowAttempt, MAX_ATTEMPTS } from './throttle'

vi.mock('@/db/client', () => import('@/test/db'))

const request = vi.hoisted(() => ({ headers: new Headers() }))
vi.mock('next/headers', () => ({ headers: async () => request.headers }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`)
  },
  notFound: () => {
    throw new Error('not found')
  },
}))
// Outside a server render React's own `cache` does not memoise; this says so plainly.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  cache: <T>(fn: T) => fn,
}))

const server = vi.hoisted(() => ({
  env: {
    APP_URL: 'http://localhost:3000',
    AUTH_SECRET: 'a-secret-of-at-least-32-characters',
  } as { APP_URL: string; AUTH_SECRET: string; SETUP_TOKEN?: string; OLIVE_NOW?: string },
}))
vi.mock('@/lib/env', () => ({ getEnv: () => server.env }))

const HOME = /^redirect \/$/

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

beforeAll(migrateDatabase)
beforeEach(async () => {
  request.headers = new Headers()
  delete server.env.SETUP_TOKEN
  delete server.env.OLIVE_NOW
  await emptyDatabase()
})

const setStatus = (id: string, status: AccountStatus) =>
  getDb().update(users).set({ status }).where(eq(users.id, id))

/** Signs in through the library and carries the resulting cookie on later calls. */
async function signedInAs(email: string) {
  const { headers } = await getAuth().api.signInEmail({
    body: { email, password: DEMO_PASSWORD },
    returnHeaders: true,
  })
  const cookie = headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ')
  request.headers = new Headers({ cookie })
}

describe('signIn', () => {
  beforeEach(() => loadDemo(getDb(), { password: DEMO_PASSWORD }))

  it('starts a session and goes home, however the address was typed', async () => {
    const attempt = actions.signIn(
      {},
      form({ email: ' Donna.L@olivelx.edu ', password: DEMO_PASSWORD, remember: 'on' }),
    )
    await expect(attempt).rejects.toThrow(HOME)
    const [session] = await getDb().select().from(sessions)
    expect(session!.userId).toBe('usr_donna')
  })

  it('ends sooner when not asked to keep someone signed in', async () => {
    const days = async (fields: Record<string, string>) => {
      await getDb().delete(sessions)
      await actions
        .signIn({}, form({ email: 'donna.l@olivelx.edu', password: DEMO_PASSWORD, ...fields }))
        .catch(() => {})
      const [session] = await getDb().select().from(sessions)
      return Math.round((session!.expiresAt.getTime() - Date.now()) / 86_400_000)
    }
    expect(await days({ remember: 'on' })).toBe(14)
    expect(await days({})).toBe(1)
  })

  it('says the same thing about a wrong password and an unknown address', async () => {
    const wrong = await actions.signIn(
      {},
      form({ email: 'donna.l@olivelx.edu', password: 'not-the-password' }),
    )
    const unknown = await actions.signIn(
      {},
      form({ email: 'nobody@olivelx.edu', password: 'not-the-password' }),
    )
    expect(wrong.error).toBeTruthy()
    expect(unknown.error).toBe(wrong.error)
    // The address comes back so it need not be retyped. The password never does.
    expect(wrong.values).toEqual({ email: 'donna.l@olivelx.edu' })
    expect(await getDb().$count(sessions)).toBe(0)
  })

  it('refuses even the right password once an address has used up its attempts', async () => {
    const email = 'donna.l@olivelx.edu'
    // All but the last are counted directly: each one through the form checks a
    // password, which is slow on purpose.
    for (let i = 1; i < MAX_ATTEMPTS; i++) await allowAttempt(email, new Date())
    const last = await actions.signIn({}, form({ email, password: 'no' }))
    expect(last.error).toMatch(/don’t match/)
    const refused = await actions.signIn({}, form({ email, password: DEMO_PASSWORD }))
    expect(refused.error).toMatch(/too many/i)
    expect(await getDb().$count(sessions)).toBe(0)
  })

  it.each(['invited', 'deactivated'] as const)(
    'answers the right password of an account that is %s as it does an unknown address',
    async (status) => {
      await setStatus('usr_donna', status)
      const signIn = (email: string) => actions.signIn({}, form({ email, password: DEMO_PASSWORD }))
      /** The first answer, and the one once the rest of the attempts are used up. */
      const answersTo = async (email: string) => {
        const first = await signIn(email)
        for (let i = 1; i < MAX_ATTEMPTS; i++) await allowAttempt(email, new Date())
        return [first.error, (await signIn(email)).error]
      }
      const unknown = await answersTo('nobody@olivelx.edu')
      expect(unknown).toEqual([expect.stringMatching(/match/), expect.stringMatching(/too many/i)])
      expect(await answersTo('donna.l@olivelx.edu')).toEqual(unknown)
      expect(await getDb().$count(sessions)).toBe(0)
    },
  )
})

describe('registration', () => {
  it('is refused by the library itself', async () => {
    const attempt = getAuth().api.signUpEmail({
      body: { email: 'eve@olive.test', password: 'long-enough-password', name: 'Eve' } as never,
    })
    await expect(attempt).rejects.toThrow()
    expect(await getDb().$count(users)).toBe(0)
  })
})

describe('the current user', () => {
  beforeEach(() => loadDemo(getDb(), { password: DEMO_PASSWORD }))

  it('is nobody without a session, and is sent to sign in', async () => {
    expect(await current.getCurrentUser()).toBeNull()
    await expect(current.requireUser()).rejects.toThrow('redirect /sign-in')
    await expect(current.requireRole('learner')).rejects.toThrow('redirect /sign-in')
  })

  it('is whoever the cookie belongs to, with their role and institution', async () => {
    await signedInAs('maya.h@olivelx.edu')
    const user = await current.requireUser()
    expect(user).toMatchObject({ id: 'usr_maya', role: 'educator', initials: 'MH' })
    expect(user.orgId).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('is nobody when the cookie was tampered with', async () => {
    await signedInAs('maya.h@olivelx.edu')
    request.headers = new Headers({
      cookie: request.headers.get('cookie')!.slice(0, -6) + 'AAAA%3D',
    })
    expect(await current.getCurrentUser()).toBeNull()
  })

  it('is nobody from the moment their account is deactivated, until they sign in again', async () => {
    const [tomas] = await getDb().select().from(users).where(eq(users.id, 'usr_tomas'))
    await signedInAs('maya.h@olivelx.edu')
    const theirs = { userId: 'usr_maya' }
    const now = '2026-05-20T10:00:00.000Z'

    expect((await deactivateAccount(tomas!, theirs, now)).ok).toBe(true)
    expect(await current.getCurrentUser()).toBeNull()
    await expect(current.requireUser()).rejects.toThrow('redirect /sign-in')

    expect((await reactivateAccount(tomas!, theirs, now)).ok).toBe(true)
    expect(await current.getCurrentUser()).toBeNull()
    await signedInAs('maya.h@olivelx.edu')
    expect(await current.requireUser()).toMatchObject({ id: 'usr_maya', role: 'educator' })
  })

  it.each(['invited', 'deactivated'] as const)(
    'is nobody while their account is %s, even with a session left',
    async (status) => {
      await signedInAs('maya.h@olivelx.edu')
      await setStatus('usr_maya', status)
      expect(await getDb().$count(sessions)).toBe(1)
      expect(await current.getCurrentUser()).toBeNull()
      const [maya] = await getDb().select().from(users).where(eq(users.id, 'usr_maya'))
      expect(maya!.lastSeenAt).toBeNull()
    },
  )

  it('is marked as seen at the moment of the request', async () => {
    const seen = async () => {
      await current.requireUser()
      const people = await getDb().select().from(users)
      return people.flatMap((p) => (p.lastSeenAt ? [`${p.id} ${p.lastSeenAt}`] : []))
    }
    await signedInAs('maya.h@olivelx.edu')
    server.env.OLIVE_NOW = '2026-05-20T21:08:30.000Z'
    expect(await seen()).toEqual(['usr_maya 2026-05-20T21:08:30.000Z'])
    server.env.OLIVE_NOW = '2026-05-20T21:09:30.000Z'
    expect(await seen()).toEqual(['usr_maya 2026-05-20T21:08:30.000Z'])
    server.env.OLIVE_NOW = '2026-05-21T00:03:00.000Z'
    expect(await seen()).toEqual(['usr_maya 2026-05-21T00:03:00.000Z'])
  })

  it('reaches only the areas their role allows', async () => {
    await signedInAs('maya.h@olivelx.edu')
    await expect(current.requireRole('educator', 'admin')).resolves.toMatchObject({
      id: 'usr_maya',
    })
    await expect(current.requireRole('admin')).rejects.toThrow('not found')
  })

  it('is nobody after signing out, even with the old cookie', async () => {
    await signedInAs('maya.h@olivelx.edu')
    await expect(actions.signOut()).rejects.toThrow('redirect /sign-in')
    expect(await current.getCurrentUser()).toBeNull()
  })
})

describe('setUp', () => {
  const fields = {
    institution: 'Olive College',
    timeZone: 'Asia/Kolkata',
    locale: 'EN-in',
    name: 'Ada Lovelace',
    email: 'Ada@Olive.test',
    password: 'correct-horse-battery',
  }

  it('creates the administrator and signs them in', async () => {
    await expect(actions.setUp({}, form(fields))).rejects.toThrow(HOME)
    const [session] = await getDb().select().from(sessions)
    const [admin] = await getDb().select().from(users)
    expect(admin).toMatchObject({ role: 'admin', email: 'ada@olive.test' })
    expect(session!.userId).toBe(admin!.id)
  })

  it('refuses a short password and keeps the rest of the form', async () => {
    const state = await actions.setUp({}, form({ ...fields, password: 'short' }))
    expect(state.error).toMatch(/12 characters/)
    expect(state.values).toEqual({
      institution: 'Olive College',
      timeZone: 'Asia/Kolkata',
      locale: 'EN-in',
      name: 'Ada Lovelace',
      email: 'Ada@Olive.test',
    })
    expect(await getDb().$count(users)).toBe(0)
  })

  it('stores the time zone as given and the locale in its usual form', async () => {
    await expect(actions.setUp({}, form(fields))).rejects.toThrow(HOME)
    const [org] = await getDb().select().from(organizations)
    expect(org).toMatchObject({ timeZone: 'Asia/Kolkata', locale: 'en-IN' })
  })

  it.each([
    ['timeZone', 'Asia/Dubay', /time zone/],
    ['timeZone', '', /time zone/],
    ['locale', 'en_US', /language tag/],
    ['locale', '', /language tag/],
  ])('refuses the %s "%s" and creates nothing', async (name, typed, error) => {
    const state = await actions.setUp({}, form({ ...fields, [name]: typed }))
    expect(state.error).toMatch(error)
    expect(state.values).toMatchObject({ institution: 'Olive College', [name]: typed })
    expect(await getDb().$count(organizations)).toBe(0)
  })

  it('is closed once anyone has an account', async () => {
    await loadDemo(getDb())
    const before = await getDb().$count(users)
    await expect(actions.setUp({}, form(fields))).rejects.toThrow('redirect /sign-in')
    expect(await getDb().$count(users)).toBe(before)
  })

  it('refuses without the right token on a server that asks for one', async () => {
    server.env.SETUP_TOKEN = 'the-real-setup-token'
    for (const token of ['', 'a-guess-at-the-token']) {
      const refused = await actions.setUp({}, form({ ...fields, token }))
      expect(refused.error).toMatch(/token/i)
    }
    expect(await getDb().$count(users)).toBe(0)

    const accepted = actions.setUp({}, form({ ...fields, token: 'the-real-setup-token' }))
    await expect(accepted).rejects.toThrow(HOME)
    expect(await getDb().$count(users)).toBe(1)
  })
})
