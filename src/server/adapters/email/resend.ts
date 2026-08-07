import { Resend } from 'resend'
import type { EmailMessage, EmailResult, EmailTransport } from '../types'

export function createResendTransport(apiKey: string, from: string): EmailTransport {
  const client = new Resend(apiKey)
  return {
    async send(message: EmailMessage): Promise<EmailResult> {
      const response = await client.emails.send({
        from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      })
      // The Resend SDK never rejects its returned promise on an API
      // error — it resolves with `data: null` and a populated `error`
      // instead. Treating that as success would silently drop the
      // message with no way for a caller to notice.
      if (response.error) {
        throw new Error(`Resend rejected the message: ${response.error.message}`)
      }
      return { id: response.data.id }
    },
  }
}
