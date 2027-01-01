import { NextIntlClientProvider } from 'next-intl'
import { getMessages } from 'next-intl/server'
import type { Namespace } from './catalogue'

/** What every page sends, because the shell and any form need it. */
export const EVERYWHERE = ['common', 'form', 'shell'] as const satisfies readonly Namespace[]

/**
 * Sends the browser the messages that the client components inside it use.
 *
 * A server component needs nothing sent: its words arrive in the markup. So the
 * root layout sends `EVERYWHERE` and no more, and whatever renders a client
 * component with words of its own wraps it in one of these. `of` names the
 * catalogue files they come from, beyond those.
 */
export async function ClientMessages({
  of = [],
  children,
}: {
  of?: readonly Namespace[]
  children: React.ReactNode
}) {
  const messages = await getMessages()
  const sent = Object.fromEntries([...EVERYWHERE, ...of].map((name) => [name, messages[name]]))
  return <NextIntlClientProvider messages={sent}>{children}</NextIntlClientProvider>
}
