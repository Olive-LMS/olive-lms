'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { signIn } from '@/server/auth/actions'
import { CheckField, Field, FormError } from '@/components/olive/form/field'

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
      <CheckField label="Keep me signed in" name="remember" defaultChecked />
      <FormError>{state.error}</FormError>
      <Button type="submit" variant="olive" size="lg" disabled={pending}>
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  )
}
