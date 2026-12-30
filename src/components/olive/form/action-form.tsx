'use client'

import { startTransition, useActionState, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/sonner'
import type { FormAction } from '@/lib/form-state'
import { cn } from '@/lib/utils'
import { FormError } from './field'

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
  /** Set on a form that creates something, so it is empty and ready for the next one. */
  adds?: boolean
  className?: string
  children: React.ReactNode
}) {
  const [state, submit, pending] = useActionState(action, {})
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (!state.done) return
    toast.success(state.done)
    if (adds) form.current?.reset()
    else form.current?.closest('details')?.removeAttribute('open')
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
          {pending ? 'Saving…' : submitLabel}
        </Button>
        <FormError>{state.error}</FormError>
      </div>
    </form>
  )
}
