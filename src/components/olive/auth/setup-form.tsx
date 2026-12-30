'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { PASSWORD_MAX, PASSWORD_MIN } from '@/lib/password'
import { setUp } from '@/server/auth/actions'
import { Field, FormError } from '@/components/olive/form/field'

export function SetupForm({ needsToken }: { needsToken: boolean }) {
  const [state, action, pending] = useActionState(setUp, {})

  return (
    <form action={action} className="flex flex-col gap-4">
      {needsToken && (
        <Field
          label="Setup token"
          name="token"
          type="password"
          autoComplete="off"
          hint="The SETUP_TOKEN value from this server’s environment."
        />
      )}
      <Field
        label="Institution"
        name="institution"
        autoComplete="organization"
        maxLength={200}
        defaultValue={state.values?.institution}
      />
      <Field
        label="Your name"
        name="name"
        autoComplete="name"
        maxLength={200}
        defaultValue={state.values?.name}
      />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        defaultValue={state.values?.email}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        hint={`At least ${PASSWORD_MIN} characters.`}
      />
      <FormError>{state.error}</FormError>
      <Button type="submit" variant="olive" size="lg" disabled={pending}>
        {pending ? 'Creating…' : 'Create administrator'}
      </Button>
    </form>
  )
}
