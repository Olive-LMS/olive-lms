import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { SignInForm } from '@/components/olive/auth/sign-in-form'
import { getCurrentUser } from '@/server/auth/current-user'
import { needsSetup } from '@/server/auth/setup'

export const metadata: Metadata = { title: 'Sign in · Olive' }

export default async function SignInPage() {
  if (await getCurrentUser()) redirect('/')
  if (await needsSetup()) redirect('/setup')

  return (
    <>
      <h1 className="mb-5 text-[22px] font-extrabold tracking-tight">Sign in</h1>
      <SignInForm />
    </>
  )
}
