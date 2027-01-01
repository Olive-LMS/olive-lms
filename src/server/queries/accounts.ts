import { and, eq } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { users } from '@/db/schema'
import type { CurrentUser } from '@/server/auth/current-user'

export type Account = typeof users.$inferSelect

/** An account the person may manage: for an administrator, any in their institution. */
export async function managedAccount(
  user: Pick<CurrentUser, 'orgId' | 'role'>,
  userId: string,
): Promise<Account | null> {
  if (user.role !== 'admin') return null
  const [account] = await getDb()
    .select()
    .from(users)
    .where(and(eq(users.id, userId), eq(users.orgId, user.orgId)))
  return account ?? null
}
