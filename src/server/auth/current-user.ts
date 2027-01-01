import { cache } from 'react'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { maySignIn } from '@/lib/account-status'
import type { Role } from '@/lib/roles'
import { requestNow } from '@/server/clock'
import { identify } from '@/server/request-log'
import { getAuth } from './auth'
import { recordSeen } from './last-seen'

export type CurrentUser = {
  id: string
  orgId: string
  name: string
  initials: string
  email: string
  program: string
  role: Role
}

/**
 * Whoever this request's session cookie belongs to, if their account is active.
 * Looked up once per request, which is also what moves their last-seen time.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Before `getAuth`, which reads the environment. Asking for the request is what
  // tells Next not to render the page while it builds, when there is none to read.
  const request = await headers()
  const session = await getAuth().api.getSession({ headers: request })
  if (!session || !maySignIn(session.user.status)) return null
  identify(session.user)
  await recordSeen(session.user, requestNow())
  const { id, orgId, name, initials, email, program, role } = session.user
  return { id, orgId, name, initials, email, program, role: role as Role }
})

/**
 * The signed-in person, or a redirect to the sign-in page.
 *
 * Every page calls this or `requireRole` itself, even though its layout has
 * already done so: moving between two pages that share a layout renders the
 * page alone, so a check that lives only in the layout is skipped.
 */
export async function requireUser(): Promise<CurrentUser> {
  return (await getCurrentUser()) ?? redirect('/sign-in')
}

/**
 * The signed-in person, provided they hold one of `roles`. Anyone else gets
 * the page an unknown address gets, which does not confirm the area exists.
 */
export async function requireRole(...roles: readonly Role[]): Promise<CurrentUser> {
  const user = await requireUser()
  return roles.includes(user.role) ? user : notFound()
}
