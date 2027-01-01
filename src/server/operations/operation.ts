import type { z } from 'zod'
import type { CurrentUser } from '@/server/auth/current-user'

/** Whoever an operation is done as. A row from `users` will do, so nobody has to be signed in. */
export type Actor = Pick<CurrentUser, 'id' | 'orgId' | 'role'>

/**
 * Why an operation changed nothing.
 *
 * - `not_found`: there is no such thing, or this actor may not know of it. The
 *   two look the same, so an id cannot be tested for existence. It has a message
 *   only when the actor could open what the thing was in.
 * - `invalid`: the input is wrong whatever else is true.
 * - `conflict`: the input is fine, and what is stored does not allow it now.
 *
 * A message is one sentence the person can act on.
 */
export type Refusal =
  { code: 'not_found'; message?: string } | { code: 'invalid' | 'conflict'; message: string }

/** What an operation answers. Anything it did not expect is thrown instead. */
export type Result<T> = { ok: true; value: T } | { ok: false; refusal: Refusal }

export const ok = <T>(value: T): Result<T> => ({ ok: true, value })

export const refused = (refusal: Refusal): Result<never> => ({ ok: false, refusal })

/** Refuses input its schema does not accept, with the first thing wrong with it. */
export const invalid = (error: z.ZodError): Result<never> =>
  refused({ code: 'invalid', message: error.issues[0]!.message })
