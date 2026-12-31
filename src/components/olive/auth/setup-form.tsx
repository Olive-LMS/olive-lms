'use client'

import { useActionState, useId } from 'react'
import { Button } from '@/components/ui/button'
import { PASSWORD_MAX, PASSWORD_MIN } from '@/lib/password'
import { setUp } from '@/server/auth/actions'
import { Field, FormError } from '@/components/olive/form/field'

export function SetupForm({
  needsToken,
  timeZones,
}: {
  needsToken: boolean
  /** Offered as someone types. Any other name the server knows is accepted too. */
  timeZones: readonly string[]
}) {
  const [state, action, pending] = useActionState(setUp, {})
  const zonesId = useId()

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
        label="Time zone"
        name="timeZone"
        list={zonesId}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={state.values?.timeZone}
        hint="Type a region or city and pick the zone, such as Asia/Dubai."
      />
      <datalist id={zonesId}>
        {timeZones.map((zone) => (
          <option key={zone} value={zone} />
        ))}
      </datalist>
      <Field
        label="Language and region"
        name="locale"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={state.values?.locale ?? 'en'}
        hint="A language tag, such as en, en-GB or ar-AE."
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
