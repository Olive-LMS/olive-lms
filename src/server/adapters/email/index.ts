import type { Env } from '@/lib/env'
import type { EmailMessage, EmailTransport } from '../types'
import { PROVIDER_KEYS } from './providers'
import { createResendTransport } from './resend'
import { createSendgridTransport } from './sendgrid'
import { createSmtpTransport } from './smtp'

export { PROVIDER_KEYS, EMAIL_PROVIDERS } from './providers'
export type { EmailProvider, EmailProviderKey } from './providers'

function assertSendable(message: EmailMessage): void {
  if (!message.to.trim()) throw new Error('Email requires a recipient')
  if (!message.subject.trim()) throw new Error('Email requires a subject')
}

/** Wrap a transport so every provider enforces the same preconditions. */
function guarded(transport: EmailTransport): EmailTransport {
  return {
    async send(message) {
      assertSendable(message)
      return transport.send(message)
    },
  }
}

/** The configured transport, or null when email is not configured. */
export function createEmailTransport(env: Env): EmailTransport | null {
  // A validated Env without a sender has no email variables set at all.
  if (!env.EMAIL_FROM) return null

  // The provider's key is looked up through the same registry `src/lib/env.ts`
  // builds its schema from, so there is no second copy of the mapping to keep
  // in step, and reading it back out here is what lets this switch avoid
  // carrying non-null assertions on the credential. A validated Env can never
  // reach the throw — the schema's superRefine already rejects that
  // combination — but proving that to the compiler here, rather than
  // asserting it away, means a provider added without its schema entry fails
  // loudly instead of handing an SDK `undefined` for its credential.
  const key = PROVIDER_KEYS[env.EMAIL_PROVIDER]
  const secret = env[key]
  if (!secret) {
    throw new Error(`${key} is required when EMAIL_PROVIDER is "${env.EMAIL_PROVIDER}"`)
  }

  switch (env.EMAIL_PROVIDER) {
    case 'resend':
      return guarded(createResendTransport(secret, env.EMAIL_FROM))
    case 'sendgrid':
      return guarded(createSendgridTransport(secret, env.EMAIL_FROM))
    case 'smtp':
      return guarded(createSmtpTransport(secret, env.EMAIL_FROM))
  }
}
