'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { APIError } from 'better-auth/api'
import { z } from 'zod'
import { getEnv } from '@/lib/env'
import type { FormState } from '@/lib/form-state'
import { canonicalLocale, isTimeZone } from '@/lib/locale'
import { PASSWORD_MAX, PASSWORD_MIN } from '@/lib/password'
import { getAuth } from './auth'
import { createInstitution, needsSetup, setupGate, tokenMatches } from './setup'
import { allowAttempt, clearAttempts, WINDOW_MINUTES } from './throttle'

const credentials = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1),
})

// One message for a wrong password, an unknown address and an account that is not
// active, so the form cannot be used to find out who has an account.
const WRONG = 'That email and password don’t match an account.'

export async function signIn(_previous: FormState, form: FormData): Promise<FormState> {
  const typed = String(form.get('email') ?? '')
  const refuse = (error: string): FormState => ({ error, values: { email: typed } })

  const parsed = credentials.safeParse({ email: typed, password: form.get('password') })
  if (!parsed.success) return refuse(WRONG)
  const { email, password } = parsed.data

  if (!(await allowAttempt(email, new Date()))) {
    return refuse(`Too many attempts. Wait ${WINDOW_MINUTES} minutes and try again.`)
  }
  try {
    await getAuth().api.signInEmail({
      body: { email, password, rememberMe: form.get('remember') === 'on' },
      headers: await headers(),
    })
  } catch (error) {
    if (error instanceof APIError && error.status === 'UNAUTHORIZED') return refuse(WRONG)
    throw error
  }
  await clearAttempts(email)
  redirect('/')
}

export async function signOut(): Promise<void> {
  await getAuth().api.signOut({ headers: await headers() })
  redirect('/sign-in')
}

const firstAdmin = z.object({
  institution: z.string().trim().min(1, 'Enter your institution’s name.').max(200),
  timeZone: z
    .string()
    .trim()
    .refine(isTimeZone, 'Enter a time zone from the list, such as Asia/Dubai.'),
  locale: z
    .string()
    .transform(canonicalLocale)
    .pipe(z.string('Enter a language tag, such as en, en-GB or ar-AE.')),
  name: z.string().trim().min(1, 'Enter your name.').max(200),
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.')),
  password: z
    .string()
    .min(PASSWORD_MIN, `Use a password of at least ${PASSWORD_MIN} characters.`)
    .max(PASSWORD_MAX, `Use a password of at most ${PASSWORD_MAX} characters.`),
})

export async function setUp(_previous: FormState, form: FormData): Promise<FormState> {
  const field = (name: string) => String(form.get(name) ?? '')
  const values = {
    institution: field('institution'),
    timeZone: field('timeZone'),
    locale: field('locale'),
    name: field('name'),
    email: field('email'),
  }
  const refuse = (error: string): FormState => ({ error, values })

  if (!(await needsSetup())) redirect('/sign-in')

  const env = getEnv()
  const gate = setupGate(env)
  if (gate === 'blocked') return refuse('Set SETUP_TOKEN on the server first.')
  if (gate === 'token' && !tokenMatches(field('token'), env.SETUP_TOKEN!)) {
    return refuse('That setup token is not the one this server was started with.')
  }

  const parsed = firstAdmin.safeParse({ ...values, password: field('password') })
  if (!parsed.success) return refuse(parsed.error.issues[0]!.message)

  if (!(await createInstitution(parsed.data))) redirect('/sign-in')
  await getAuth().api.signInEmail({
    body: { email: parsed.data.email, password: parsed.data.password },
    headers: await headers(),
  })
  redirect('/')
}
