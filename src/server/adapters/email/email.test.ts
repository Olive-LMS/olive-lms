import { describe, it, expect, vi, beforeEach } from 'vitest'
import { parseEnv } from '@/lib/env'
import type { EmailTransport } from '../types'
import { createEmailTransport } from './index'

const sendMock = vi.fn()

vi.mock('resend', () => ({
  Resend: class {
    emails = { send: (...args: unknown[]) => sendMock('resend', ...args) }
  },
}))
vi.mock('@sendgrid/mail', () => ({
  default: {
    setApiKey: vi.fn(),
    send: (...args: unknown[]) => sendMock('sendgrid', ...args),
  },
}))
vi.mock('nodemailer', () => ({
  default: {
    createTransport: () => ({
      sendMail: (...args: unknown[]) => sendMock('smtp', ...args),
    }),
  },
}))

const base = {
  DATABASE_URL: 'postgres://olive:olive@localhost:5432/olive',
  APP_URL: 'http://localhost:3000',
  EMAIL_FROM: 'Olive <no-reply@olive.test>',
}

// Each fixture mirrors that provider's real response envelope, not a
// shared guess — a mock shaped like the wrong SDK would let a transport
// that misreads its response pass anyway.
const cases = [
  {
    name: 'resend',
    env: { ...base, EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_x' },
    successResponse: { data: { id: 're_1' }, error: null },
    expectedId: 're_1',
    // The Resend SDK never rejects on an API error; it resolves with a
    // null `data` and a populated `error`. A transport that doesn't
    // check for this reports success on a message that was never sent.
    simulateFailure: () =>
      sendMock.mockResolvedValue({
        data: null,
        error: { message: 'API key is invalid', statusCode: 401, name: 'validation_error' },
      }),
  },
  {
    name: 'sendgrid',
    env: { ...base, EMAIL_PROVIDER: 'sendgrid', SENDGRID_API_KEY: 'SG.x' },
    successResponse: [{ statusCode: 202, headers: { 'x-message-id': 'sg_1' }, body: '' }, {}],
    expectedId: 'sg_1',
    // The SendGrid SDK rejects its returned promise on an API error.
    simulateFailure: () => sendMock.mockRejectedValue(new Error('Unauthorized')),
  },
  {
    name: 'smtp',
    env: { ...base, EMAIL_PROVIDER: 'smtp', SMTP_URL: 'smtp://localhost:1025' },
    successResponse: { messageId: 'smtp_1' },
    expectedId: 'smtp_1',
    // nodemailer rejects its returned promise on a delivery failure.
    simulateFailure: () => sendMock.mockRejectedValue(new Error('Connection refused')),
  },
] as const

describe.each(cases)(
  'EmailTransport contract: $name',
  ({ name, env, successResponse, expectedId, simulateFailure }) => {
    let transport: EmailTransport

    beforeEach(() => {
      sendMock.mockReset()
      sendMock.mockResolvedValue(successResponse)
      transport = createEmailTransport(env as never)!
    })

    it('sends a message and returns the provider-issued id', async () => {
      const result = await transport.send({
        to: 'student@olive.test',
        subject: 'Your lecture starts in an hour',
        html: '<p>See you there.</p>',
      })
      expect(result.id).toBe(expectedId)
      expect(sendMock).toHaveBeenCalledOnce()
      expect(sendMock.mock.calls[0][0]).toBe(name)
    })

    it('rejects a message with no recipient', async () => {
      await expect(transport.send({ to: '', subject: 'x', html: '<p>x</p>' })).rejects.toThrow(
        /recipient/i,
      )
    })

    it('rejects a message with no subject', async () => {
      await expect(
        transport.send({ to: 'a@olive.test', subject: '', html: '<p>x</p>' }),
      ).rejects.toThrow(/subject/i)
    })

    it('rejects when the provider reports failure', async () => {
      simulateFailure()
      await expect(
        transport.send({ to: 'student@olive.test', subject: 'x', html: '<p>x</p>' }),
      ).rejects.toThrow()
    })
  },
)

describe('createEmailTransport', () => {
  it('reports that email is not configured when no email variable is set', () => {
    const env = parseEnv({
      DATABASE_URL: base.DATABASE_URL,
      APP_URL: base.APP_URL,
      AUTH_SECRET: 'a-secret-of-at-least-32-characters',
    })
    expect(createEmailTransport(env)).toBeNull()
  })
})

describe('SendGrid text body', () => {
  const message = { to: 'student@olive.test', subject: 'x', html: '<p>x</p>' }
  const env = { ...base, EMAIL_PROVIDER: 'sendgrid', SENDGRID_API_KEY: 'SG.x' }

  beforeEach(() => {
    sendMock.mockReset()
    sendMock.mockResolvedValue([{ headers: { 'x-message-id': 'sg_1' } }, {}])
  })

  it('is left out when the message has none', async () => {
    await createEmailTransport(env as never)!.send(message)
    expect(sendMock.mock.calls[0][1]).not.toHaveProperty('text')
  })

  it('is sent when the message has one', async () => {
    await createEmailTransport(env as never)!.send({ ...message, text: 'See you there.' })
    expect(sendMock.mock.calls[0][1]).toMatchObject({ text: 'See you there.' })
  })
})
