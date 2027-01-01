/**
 * Where an account is in its life.
 *
 * - `invited`: made for somebody who has not taken it up yet.
 * - `active`: in use.
 * - `deactivated`: closed by an administrator. Everything the person did stays,
 *   and reactivating it puts them back where they were.
 */
export const ACCOUNT_STATUSES = ['invited', 'active', 'deactivated'] as const
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number]

/** Whether an account may be signed in to, and whether a session it has still counts. */
export const maySignIn = (status: AccountStatus): boolean => status === 'active'
