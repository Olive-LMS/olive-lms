import { and, asc, eq } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { sessions, users } from '@/db/schema'
import { managedAccount, type Account } from '@/server/queries/accounts'
import { ok, refused, type Actor, type MessageKey, type Result } from './operation'

/**
 * Closes an account and signs its owner out everywhere. Nothing else of theirs
 * is touched.
 */
export async function deactivateAccount(
  actor: Actor,
  input: { userId: string },
  now: string,
): Promise<Result<Account>> {
  const account = await managedAccount(actor, input.userId)
  if (!account) return refused({ code: 'not_found' })
  if (account.id === actor.id) {
    return refused({ code: 'conflict', message: 'people.deactivate.own' satisfies MessageKey })
  }
  return getDb().transaction(async (tx) => {
    // Two administrators deactivating each other at once take turns at this
    // lock, and the second is no longer one. So somebody is always left who can
    // reactivate an account.
    const administrators = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.orgId, actor.orgId), eq(users.role, 'admin'), eq(users.status, 'active')))
      .orderBy(asc(users.id))
      .for('no key update')
    if (!administrators.some(({ id }) => id === actor.id)) return refused({ code: 'not_found' })

    const [deactivated] = await tx
      .update(users)
      .set({ status: 'deactivated', updatedAt: new Date(now) })
      .where(and(eq(users.id, account.id), eq(users.status, 'active')))
      .returning()
    if (!deactivated) {
      return refused({
        code: 'conflict',
        message: 'people.deactivate.notActive' satisfies MessageKey,
      })
    }
    await tx.delete(sessions).where(eq(sessions.userId, account.id))
    return ok(deactivated)
  })
}

/** Opens a deactivated account again. Its owner signs in with the password they had. */
export async function reactivateAccount(
  actor: Actor,
  input: { userId: string },
  now: string,
): Promise<Result<Account>> {
  const account = await managedAccount(actor, input.userId)
  if (!account) return refused({ code: 'not_found' })
  return getDb().transaction(async (tx) => {
    const [reactivated] = await tx
      .update(users)
      .set({ status: 'active', updatedAt: new Date(now) })
      .where(and(eq(users.id, account.id), eq(users.status, 'deactivated')))
      .returning()
    if (!reactivated) {
      return refused({
        code: 'conflict',
        message: 'people.reactivate.notDeactivated' satisfies MessageKey,
      })
    }
    // A sign-in under way as the account closed can have left a session behind,
    // which would count again from here.
    await tx.delete(sessions).where(eq(sessions.userId, account.id))
    return ok(reactivated)
  })
}
