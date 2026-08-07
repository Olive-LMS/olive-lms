import nodemailer from 'nodemailer'
import type { EmailMessage, EmailResult, EmailTransport } from '../types'

/**
 * Plain SMTP. Institutional self-hosters frequently mandate an internal
 * relay and cannot send through a third-party SaaS, so this is a first-class
 * transport rather than a fallback.
 */
export function createSmtpTransport(url: string, from: string): EmailTransport {
  const transporter = nodemailer.createTransport(url)
  return {
    async send(message: EmailMessage): Promise<EmailResult> {
      const info = await transporter.sendMail({
        from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      })
      // `createTransport` was called with a connection string, which
      // resolves nodemailer's overload to `SMTPTransport.SentMessageInfo`,
      // where `messageId` is a required `string` — no cast or fallback
      // needed, and none should be added if that ever stops being true.
      return { id: info.messageId }
    },
  }
}
