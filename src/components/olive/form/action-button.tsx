'use client'

import { useTransition } from 'react'
import { Button, type ButtonProps } from '@/components/ui/button'
import { toast } from '@/components/ui/sonner'
import type { FormAction } from '@/lib/form-state'

/** A button that runs a server action on its own. Both answers are announced as toasts. */
export function ActionButton({
  action,
  values,
  confirm,
  children,
  ...props
}: Omit<ButtonProps, 'onClick' | 'type'> & {
  action: FormAction
  values: Record<string, string>
  /** Asked first when the action cannot be undone. */
  confirm?: string
}) {
  const [pending, startTransition] = useTransition()

  return (
    <Button
      type="button"
      // Not `disabled`, which would drop keyboard focus on every press of a
      // button meant to be pressed several times, like the ones that reorder.
      aria-disabled={pending}
      onClick={() => {
        if (pending || (confirm && !window.confirm(confirm))) return
        const data = new FormData()
        for (const [name, value] of Object.entries(values)) data.set(name, value)
        startTransition(async () => {
          const { error, done } = await action({}, data)
          if (error) toast.error(error)
          else if (done) toast.success(done)
        })
      }}
      {...props}
    >
      {children}
    </Button>
  )
}
