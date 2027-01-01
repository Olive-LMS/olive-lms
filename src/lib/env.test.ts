import { readdirSync, readFileSync } from 'node:fs'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { EXAMPLE_AUTH_SECRET, parseEnv } from './env'

const valid = {
  DATABASE_URL: 'postgres://olive:olive@localhost:5432/olive',
  APP_URL: 'http://localhost:3000',
  AUTH_SECRET: 'a-secret-of-at-least-32-characters',
  EMAIL_FROM: 'Olive <no-reply@olive.test>',
  EMAIL_PROVIDER: 'resend',
  RESEND_API_KEY: 're_test_key',
}

describe('parseEnv', () => {
  it('accepts a valid environment', () => {
    const env = parseEnv(valid)
    expect(env.DATABASE_URL).toBe(valid.DATABASE_URL)
    expect(env.EMAIL_PROVIDER).toBe('resend')
  })

  it('names the missing variable when one is absent', () => {
    const { DATABASE_URL: _omitted, ...rest } = valid
    expect(() => parseEnv(rest)).toThrow(/DATABASE_URL/)
  })

  it('rejects an unknown email provider', () => {
    expect(() => parseEnv({ ...valid, EMAIL_PROVIDER: 'carrier-pigeon' })).toThrow(/EMAIL_PROVIDER/)
  })

  it('requires the api key that matches the chosen provider', () => {
    const { RESEND_API_KEY: _omitted, ...rest } = valid
    expect(() => parseEnv(rest)).toThrow(/RESEND_API_KEY/)
  })

  it('requires SMTP_URL when the provider is smtp', () => {
    const { RESEND_API_KEY: _omitted, ...rest } = valid
    expect(() => parseEnv({ ...rest, EMAIL_PROVIDER: 'smtp' })).toThrow(/SMTP_URL/)
  })

  it('starts with no email variables set', () => {
    const { EMAIL_FROM: _from, EMAIL_PROVIDER: _provider, RESEND_API_KEY: _key, ...rest } = valid
    const env = parseEnv(rest)
    expect(env.EMAIL_PROVIDER).toBe('smtp')
    expect(env.EMAIL_FROM).toBeUndefined()
  })

  it('sends through smtp when email is configured without naming a provider', () => {
    const { EMAIL_PROVIDER: _provider, RESEND_API_KEY: _key, ...rest } = valid
    const env = parseEnv({ ...rest, SMTP_URL: 'smtp://localhost:1025' })
    expect(env.EMAIL_PROVIDER).toBe('smtp')
  })

  it('refuses email that is only partly configured', () => {
    const { EMAIL_FROM: from, EMAIL_PROVIDER: _provider, RESEND_API_KEY: _key, ...rest } = valid
    expect(() => parseEnv({ ...rest, EMAIL_FROM: from })).toThrow(/SMTP_URL/)
    expect(() => parseEnv({ ...rest, EMAIL_PROVIDER: 'smtp' })).toThrow(/EMAIL_FROM/)
    expect(() => parseEnv({ ...rest, SMTP_URL: 'smtp://localhost:1025' })).toThrow(/EMAIL_FROM/)
    expect(() => parseEnv({ ...rest, SENDGRID_API_KEY: 'SG.x' })).toThrow(/EMAIL_FROM/)
  })

  it('refuses a session secret short enough to guess', () => {
    expect(() => parseEnv({ ...valid, AUTH_SECRET: 'x'.repeat(31) })).toThrow(/AUTH_SECRET/)
  })

  it('accepts the published example secret everywhere but production', () => {
    const example = { ...valid, AUTH_SECRET: EXAMPLE_AUTH_SECRET }
    expect(() => parseEnv({ ...example, NODE_ENV: 'development' })).not.toThrow()
    expect(() => parseEnv({ ...example, NODE_ENV: 'production' })).toThrow(/AUTH_SECRET/)
    expect(() => parseEnv({ ...valid, NODE_ENV: 'production' })).not.toThrow()
  })

  it('keeps files on disk unless told otherwise', () => {
    expect(parseEnv(valid)).toMatchObject({ STORAGE_PROVIDER: 'disk', UPLOAD_MAX_MB: 100 })
  })

  it('requires everything a bucket is reached with', () => {
    const s3 = {
      ...valid,
      STORAGE_PROVIDER: 's3',
      S3_BUCKET: 'olive',
      S3_ACCESS_KEY_ID: 'key',
      S3_SECRET_ACCESS_KEY: 'secret',
    }
    expect(() => parseEnv(s3)).not.toThrow()
    for (const name of ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY']) {
      expect(() => parseEnv({ ...s3, [name]: undefined }), name).toThrow(name)
    }
  })

  it('runs jobs in the web server unless told otherwise, and knows no third place', () => {
    expect(parseEnv(valid).JOB_WORKER).toBe('in-process')
    expect(parseEnv({ ...valid, JOB_WORKER: 'separate' }).JOB_WORKER).toBe('separate')
    expect(() => parseEnv({ ...valid, JOB_WORKER: 'off' })).toThrow(/JOB_WORKER/)
  })

  it('takes a fixed clock only as a full instant', () => {
    expect(() => parseEnv({ ...valid, OLIVE_NOW: '2026-05-20' })).toThrow(/OLIVE_NOW/)
    expect(parseEnv({ ...valid, OLIVE_NOW: '2026-05-20T10:00:00.000Z' }).OLIVE_NOW).toBe(
      '2026-05-20T10:00:00.000Z',
    )
  })
})

describe('getEnv', () => {
  // Each test resets the module registry and re-imports `./env` so it gets
  // its own module-private `cached` value, independent of the other tests
  // in this file (including the static `parseEnv` import above).
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('memoizes a successful parse instead of re-parsing on every call', async () => {
    vi.stubEnv('DATABASE_URL', valid.DATABASE_URL)
    vi.stubEnv('APP_URL', valid.APP_URL)
    vi.stubEnv('AUTH_SECRET', valid.AUTH_SECRET)
    vi.stubEnv('EMAIL_FROM', valid.EMAIL_FROM)
    vi.stubEnv('EMAIL_PROVIDER', valid.EMAIL_PROVIDER)
    vi.stubEnv('RESEND_API_KEY', valid.RESEND_API_KEY)

    vi.resetModules()
    const { getEnv } = await import('./env')

    const first = getEnv()
    const second = getEnv()

    // Reference equality only holds if the second call returned the cached
    // object instead of running the schema again.
    expect(second).toBe(first)
  })

  it('does not cache a failed parse, so a later call can succeed once the environment is fixed', async () => {
    vi.stubEnv('DATABASE_URL', undefined)
    vi.stubEnv('APP_URL', valid.APP_URL)
    vi.stubEnv('AUTH_SECRET', valid.AUTH_SECRET)
    vi.stubEnv('EMAIL_FROM', valid.EMAIL_FROM)
    vi.stubEnv('EMAIL_PROVIDER', valid.EMAIL_PROVIDER)
    vi.stubEnv('RESEND_API_KEY', valid.RESEND_API_KEY)

    vi.resetModules()
    const { getEnv } = await import('./env')

    expect(() => getEnv()).toThrow(/DATABASE_URL/)

    vi.stubEnv('DATABASE_URL', valid.DATABASE_URL)

    expect(getEnv().DATABASE_URL).toBe(valid.DATABASE_URL)
  })
})

describe('settings in the browser', () => {
  it('has none, because Next would fix their values when the image is built', () => {
    const prefix = 'NEXT_' + 'PUBLIC_'
    const named = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file))
      .filter((file) => readFileSync(`src/${file}`, 'utf8').includes(prefix))
    expect(named).toEqual([])
  })
})
