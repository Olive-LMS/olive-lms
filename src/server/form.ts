import { revalidatePath } from 'next/cache'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import type { FormState } from '@/lib/form-state'
import type { Result } from '@/server/operations/operation'

export const field = (form: FormData, name: string): string => String(form.get(name) ?? '').trim()

/** For an action that writes its own sentence. An operation has one that names messages. */
export const requiredText = (message: string) => z.string().min(1, message).max(200)

/** A calendar day as a date input sends it. Rejects a day the month does not have. */
export const day = (message: string) => z.iso.date(message)

/** Work due on a day can arrive until that day ends. */
export const endOf = (date: string) => `${date}T23:59:00.000Z`

export const refuse = (error: z.ZodError | string): FormState => ({
  error: typeof error === 'string' ? error : error.issues[0]!.message,
})

/** Answers a successful save, and drops every page the browser is holding a copy of. */
export function saved(done: string): FormState {
  revalidatePath('/', 'layout')
  return { done }
}

/**
 * Answers a form with what its operation did, in the institution's language. A
 * refusal with nothing to say is the page an unknown address gets; any other is
 * shown beside the button.
 */
export async function answer<T>(result: Result<T>, done: (value: T) => string): Promise<FormState> {
  if (result.ok) return saved(done(result.value))
  const { message, values } = result.refusal
  if (message === undefined) notFound()
  const t = await getTranslations()
  return refuse(t(message, values))
}
