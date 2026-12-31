import { createHash, timingSafeEqual } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { hashPassword } from 'better-auth/crypto'
import { getDb } from '@/db/client'
import { accounts, gradingSchemes, organizations, users } from '@/db/schema'
import type { Env } from '@/lib/env'
import { newId } from '@/lib/id'
import { initialsOf, slugify } from '@/lib/names'
import { STANDARD_GRADING_SCHEME } from '@/server/grading/standard-scheme'

/** Any constant works, as long as nothing else in the application locks on it. */
const SETUP_LOCK = 7_350_112

/** True until the first account exists. */
export async function needsSetup(): Promise<boolean> {
  const [anyone] = await getDb().select({ id: users.id }).from(users).limit(1)
  return !anyone
}

/**
 * What stands between a visitor and claiming an empty installation.
 *
 * A server is reachable from the moment it starts, so in production whoever
 * finds it first could make themselves its administrator. `SETUP_TOKEN` proves
 * they run it, and without one a production server stays unclaimable.
 */
export type SetupGate = 'open' | 'token' | 'blocked'

export function setupGate(env: Pick<Env, 'NODE_ENV' | 'SETUP_TOKEN'>): SetupGate {
  if (env.SETUP_TOKEN) return 'token'
  return env.NODE_ENV === 'production' ? 'blocked' : 'open'
}

/** Compared as digests, which are equal in length and so take equal time. */
export function tokenMatches(given: string, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest()
  return timingSafeEqual(digest(given), digest(expected))
}

export type FirstAdmin = {
  institution: string
  timeZone: string
  locale: string
  name: string
  email: string
  password: string
}

/**
 * Creates the institution, its letter scale and its first administrator.
 *
 * Answers false when somebody already has an account. That check and the
 * inserts share a lock, so of two people submitting at once exactly one
 * becomes the administrator.
 */
export async function createInstitution(input: FirstAdmin): Promise<boolean> {
  const password = await hashPassword(input.password)

  return getDb().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${SETUP_LOCK})`)
    const [anyone] = await tx.select({ id: users.id }).from(users).limit(1)
    if (anyone) return false

    const [org] = await tx
      .insert(organizations)
      .values({
        name: input.institution,
        slug: slugify(input.institution) || 'institution',
        timeZone: input.timeZone,
        locale: input.locale,
      })
      .returning()
    await tx.insert(gradingSchemes).values({ orgId: org!.id, ...STANDARD_GRADING_SCHEME })

    const userId = newId('usr')
    await tx.insert(users).values({
      id: userId,
      orgId: org!.id,
      name: input.name,
      initials: initialsOf(input.name),
      email: input.email.toLowerCase(),
      role: 'admin',
    })
    await tx
      .insert(accounts)
      .values({ userId, accountId: userId, providerId: 'credential', password })
    return true
  })
}
