import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { SetupForm } from '@/components/olive/auth/setup-form'
import { getEnv } from '@/lib/env'
import { timeZoneNames } from '@/lib/locale'
import { needsSetup, setupGate } from '@/server/auth/setup'

export const metadata: Metadata = { title: 'Set up · Olive' }

/** Creates the first administrator. Closed for good once anyone has an account. */
export default async function SetupPage() {
  // Nothing here reads the request, so without this the answer to "does
  // anyone have an account yet" would be fixed at build time.
  await connection()
  if (!(await needsSetup())) redirect('/sign-in')
  const gate = setupGate(getEnv())

  return (
    <>
      <h1 className="mb-2 text-[22px] font-extrabold tracking-tight">Set up Olive</h1>
      {gate === 'blocked' ? (
        <p className="text-sm text-muted-foreground">
          Set <code>SETUP_TOKEN</code> in this server’s environment to a value only you know,
          restart it, and come back here to create the first administrator.
        </p>
      ) : (
        <>
          <p className="mb-5 text-sm text-muted-foreground">
            Name your institution and create its first administrator.
          </p>
          <SetupForm needsToken={gate === 'token'} timeZones={timeZoneNames()} />
        </>
      )}
    </>
  )
}
