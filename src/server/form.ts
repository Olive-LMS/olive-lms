import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import type { FormState } from '@/lib/form-state'

export const field = (form: FormData, name: string): string => String(form.get(name) ?? '').trim()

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
