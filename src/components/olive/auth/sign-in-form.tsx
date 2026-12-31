'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { signIn } from '@/server/auth/actions'
import { Field, FormError } from './field'

export function SignInForm() {
  const [state, action, pending] = useActionState(signIn, {})

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        defaultValue={state.values?.email}
      />
      <Field label="Password" name="password" type="password" autoComplete="current-password" />
      <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
        <input type="checkbox" name="remember" defaultChecked className="size-4 accent-primary" />
        Keep me signed in
      </label>
      <FormError>{state.error}</FormError>
      <Button type="submit" variant="olive" size="lg" disabled={pending}>
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  )
}
