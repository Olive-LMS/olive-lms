/**
 * The one place that records which environment variable each email
 * provider needs.
 *
 * `src/lib/env.ts` derives both the `EMAIL_PROVIDER` enum and the
 * cross-field check that requires the matching key from this object, and
 * `createEmailTransport` reads the same object to find the key it needs.
 * Adding a provider is therefore one edit here plus its transport, rather
 * than two independent lists a human has to keep in step — the previous
 * arrangement, where the factory's non-null assertions were only sound
 * because someone remembered to add the provider to the schema check too.
 *
 * This lives in its own module rather than in `./index.ts` because
 * `env.ts` imports it: `./index.ts` pulls in all three vendor SDKs, so
 * importing the registry from there would make every consumer of `env.ts`
 * — including tooling that never sends mail — load `resend`,
 * `@sendgrid/mail`, and `nodemailer`, and would close an import cycle
 * between the two modules.
 */
export const PROVIDER_KEYS = {
  resend: 'RESEND_API_KEY',
  sendgrid: 'SENDGRID_API_KEY',
  smtp: 'SMTP_URL',
} as const

/** A supported `EMAIL_PROVIDER` value. */
export type EmailProvider = keyof typeof PROVIDER_KEYS

/** The environment variable name a given provider requires. */
export type EmailProviderKey = (typeof PROVIDER_KEYS)[EmailProvider]

/**
 * `Object.keys` widens to `string[]`, which `z.enum` cannot accept. The
 * cast restores the key type the object literal already guarantees; the
 * non-empty tuple shape is what `z.enum` requires and is true by
 * construction as long as this object has at least one entry.
 */
export const EMAIL_PROVIDERS = Object.keys(PROVIDER_KEYS) as [EmailProvider, ...EmailProvider[]]
