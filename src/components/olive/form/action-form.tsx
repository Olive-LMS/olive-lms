'use client'

import { startTransition, useActionState, useEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/sonner'
import type { FormAction, FormState } from '@/lib/form-state'
import { cn } from '@/lib/utils'
import { FormError } from './field'

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

/** What each field a person fills in holds. Fields made of more than one control keep their own. */
function filledIn(form: HTMLFormElement) {
  const held = new Map<Control, string | boolean>()
  for (const control of form.elements) {
    if (control instanceof HTMLInputElement) {
      if (control.type === 'hidden' || control.type === 'file') continue
      held.set(control, control.type === 'checkbox' ? control.checked : control.value)
    } else if (control instanceof HTMLTextAreaElement || control instanceof HTMLSelectElement) {
      held.set(control, control.value)
    }
  }
  return held
}

/** Empties a form, apart from what has been filled in since it was `sent`. */
function emptySent(form: HTMLFormElement, sent: Map<Control, string | boolean>) {
  const since = [...filledIn(form)].filter(([c, held]) => sent.has(c) && sent.get(c) !== held)
  form.reset()
  for (const [control, held] of since) {
    if (typeof held === 'string') control.value = held
    else (control as HTMLInputElement).checked = held
  }
}

/**
 * A form that saves through a server action.
 *
 * A refusal stays beside the button, with everything typed still in place. A
 * success is announced as a toast, and folds away the `Disclosure` the form
 * is in.
 */
export function ActionForm({
  action,
  hidden = {},
  submitLabel,
  adds = false,
  className,
  children,
}: {
  action: FormAction
  /** What the form is about: ids the person filling it in has no reason to see. */
  hidden?: Record<string, string>
  submitLabel: string
  /**
   * Set on a form that creates something, so it is empty and ready for the next
   * one. Whatever was typed while it was saving stays.
   */
  adds?: boolean
  className?: string
  children: React.ReactNode
}) {
  const t = useTranslations('form')
  const [state, submit, pending] = useActionState<FormState, FormData>(async (previous, data) => {
    const next = await action(previous, data)
    // Said here and not in an effect, because what was saved can replace this
    // form on the page, and an effect of a form that is gone never runs.
    if (next.done) toast.success(next.done)
    return next
  }, {})
  const form = useRef<HTMLFormElement>(null)
  const sent = useRef(new Map<Control, string | boolean>())

  useEffect(() => {
    if (!state.done || !form.current) return
    if (adds) emptySent(form.current, sent.current)
    else form.current.closest('details')?.removeAttribute('open')
  }, [state, adds])

  return (
    <form
      ref={form}
      action={submit}
      // Submitted by hand because React empties a form whose `action` it ran
      // itself, refused or not, and a refusal should cost nobody their typing.
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        sent.current = filledIn(event.currentTarget)
        startTransition(() => submit(data))
      }}
      className={cn('flex flex-col gap-4', className)}
    >
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="olive" disabled={pending}>
          {pending ? t('saving') : submitLabel}
        </Button>
        <FormError>{state.error}</FormError>
      </div>
    </form>
  )
}
