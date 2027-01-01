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

/**
 * The value `.env.example` ships, so a fresh checkout can sign in without a
 * setup step. It is public, and anyone holding the secret can forge a session,
 * so a production process refuses it.
 */
export const EXAMPLE_AUTH_SECRET = 'development-only-secret-replace-in-production'

/** Setting any one of these asks for email, so the rest of what it needs is required. */
const EMAIL_VARIABLES = ['EMAIL_PROVIDER', 'EMAIL_FROM', ...Object.values(PROVIDER_KEYS)] as const

const schema = z
  .object({
    NODE_ENV: z.string().optional(),
    DATABASE_URL: z.string().url(),
    APP_URL: z.string().url(),
    /** Signs session cookies. */
    AUTH_SECRET: z.string().min(32),
    /** Proves that whoever opens `/setup` first runs this server. */
    SETUP_TOKEN: z.string().min(16).optional(),
    /** Holds the application's clock still, so a browser test sees fixed dates. */
    OLIVE_NOW: z.iso.datetime().optional(),
    /** Email is optional: none of its variables need be set. */
    EMAIL_FROM: z.string().min(1).optional(),
    EMAIL_PROVIDER: z.enum(EMAIL_PROVIDERS).optional(),
    ...providerKeyFields,
    /** Where uploaded files are kept: a folder on this server, or an S3-compatible service. */
    STORAGE_PROVIDER: z.enum(['disk', 's3']).default('disk'),
    STORAGE_DIR: z.string().min(1).default('./storage'),
    S3_BUCKET: z.string().optional(),
    S3_REGION: z.string().default('us-east-1'),
    /** Left out for Amazon S3 itself. */
    S3_ENDPOINT: z.string().url().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    /** The largest file anyone can upload, in megabytes. */
    UPLOAD_MAX_MB: z.coerce.number().int().min(1).max(2000).default(100),
    /** What runs background jobs: the web server, or only `pnpm worker`. */
    JOB_WORKER: z.enum(['in-process', 'separate']).default('in-process'),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && env.AUTH_SECRET === EXAMPLE_AUTH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AUTH_SECRET'],
        message: 'is the public example value; generate one with: openssl rand -base64 32',
      })
    }
    if (EMAIL_VARIABLES.some((name) => env[name])) {
      const provider = env.EMAIL_PROVIDER ?? 'smtp'
      const key = PROVIDER_KEYS[provider]
      if (!env[key]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: `${key} is required when EMAIL_PROVIDER is "${provider}"`,
        })
      }
      if (!env.EMAIL_FROM) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['EMAIL_FROM'],
          message: 'EMAIL_FROM is required to send email',
        })
      }
    }
    if (env.STORAGE_PROVIDER === 's3') {
      for (const name of ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const) {
        if (env[name]) continue
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [name],
          message: `${name} is required when STORAGE_PROVIDER is "s3"`,
        })
      }
    }
  })
  .transform((env) => ({ ...env, EMAIL_PROVIDER: env.EMAIL_PROVIDER ?? ('smtp' as const) }))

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
