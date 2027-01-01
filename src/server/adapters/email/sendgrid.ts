import sendgrid from '@sendgrid/mail'
import type { EmailMessage, EmailResult, EmailTransport } from '../types'

export function createSendgridTransport(apiKey: string, from: string): EmailTransport {
  sendgrid.setApiKey(apiKey)
  return {
    async send(message: EmailMessage): Promise<EmailResult> {
      const [response] = await sendgrid.send({
        from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        // SendGrid rejects a content part with an empty value.
        ...(message.text ? { text: message.text } : {}),
      })
      // SendGrid's Mail Send API returns the accepted message's id in
      // the `x-message-id` response header, not in the response body.
      // The SDK types that header bag as `any` since it passes the
      // underlying HTTP client's headers through unmodified; the cast
      // below only narrows that `any`, it doesn't introduce one.
      const headers = response.headers as Record<string, string | undefined>
      const id = headers['x-message-id']
      if (!id) {
        throw new Error('SendGrid accepted the message but returned no x-message-id header')
      }
      return { id }
    },
  }
}
