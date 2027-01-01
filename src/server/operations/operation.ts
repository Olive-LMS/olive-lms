import type { MessageKeys, NestedKeyOf } from 'next-intl'
import type { z } from 'zod'
import type { Messages } from '@/i18n/catalogue'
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
 * A message is one sentence the person can act on, named by its key in the
 * catalogue: whoever answers the request knows which language to say it in.
 */
export type Refusal =
  | { code: 'not_found'; message?: MessageKey; values?: MessageValues }
  | { code: 'invalid' | 'conflict'; message: MessageKey; values?: MessageValues }

/** A message anywhere in the catalogue, by its full key. */
export type MessageKey = MessageKeys<Messages, NestedKeyOf<Messages>>

/** What a message's placeholders are filled in with. */
export type MessageValues = Readonly<Record<string, string | number>>

/** What an operation answers. Anything it did not expect is thrown instead. */
export type Result<T> = { ok: true; value: T } | { ok: false; refusal: Refusal }

export const ok = <T>(value: T): Result<T> => ({ ok: true, value })

export const refused = (refusal: Refusal): { ok: false; refusal: Refusal } => ({
  ok: false,
  refusal,
})

/**
 * Refuses input its schema does not accept, with the first thing wrong with it.
 * The schema names a message for everything a person can get wrong.
 */
export function invalid(error: z.ZodError) {
  const issue = error.issues[0]!
  return refused({
    code: 'invalid',
    message: issue.message as MessageKey,
    values: issue.code === 'too_big' ? { maximum: Number(issue.maximum) } : undefined,
  })
}

/** For an id that leads to nothing in a course the actor teaches. */
export const NOT_IN_COURSE: Refusal = {
  code: 'not_found',
  message: 'teaching.gone' satisfies MessageKey,
}
