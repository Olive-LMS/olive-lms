import { z } from 'zod'
import {
  EMAIL_PROVIDERS,
  PROVIDER_KEYS,
  type EmailProviderKey,
} from '@/server/adapters/email/providers'

/**
 * One optional string field per provider key, generated from the registry
 * so the schema cannot fall out of step with it: a provider added to
 * `PROVIDER_KEYS` gets its variable declared here automatically.
 */
const providerKeyFields = Object.fromEntries(
  Object.values(PROVIDER_KEYS).map((key) => [key, z.string().optional()]),
) as Record<EmailProviderKey, z.ZodOptional<z.ZodString>>

const schema = z
  .object({
    DATABASE_URL: z.string().url(),
    APP_URL: z.string().url(),
    EMAIL_FROM: z.string().min(1),
    EMAIL_PROVIDER: z.enum(EMAIL_PROVIDERS),
    ...providerKeyFields,
  })
  .superRefine((env, ctx) => {
    const key = PROVIDER_KEYS[env.EMAIL_PROVIDER]
    if (!env[key]) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: `${key} is required when EMAIL_PROVIDER is "${env.EMAIL_PROVIDER}"`,
      })
    }
  })

export type Env = z.infer<typeof schema>

/**
 * Validate a supplied environment source against the schema, throwing an
 * error that names every offending variable when it does not match.
 */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source)
  if (!result.success) {
    const detail = result.error.issues
      .map((issue) => `  ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n')
    throw new Error(`Invalid environment configuration:\n${detail}`)
  }
  return result.data
}

let cached: Env | undefined

/**
 * Validate and cache `process.env` on first access, rather than at module
 * import time. This keeps importing this module side-effect free (safe
 * for tests and tooling that only need `parseEnv`) while still failing
 * fast the first time configuration is actually read, with a message
 * naming every offending variable, so a misconfigured deployment breaks
 * immediately rather than at the first email send or database query.
 */
export function getEnv(): Env {
  if (!cached) {
    cached = parseEnv(process.env)
  }
  return cached
}
