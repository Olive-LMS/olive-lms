import { createFormatter, createTranslator } from 'next-intl'
import type { Namespace } from '@/i18n/catalogue'
import { formats } from '@/i18n/formats'
import messages from '@/i18n/messages/en'

/** What a test reads the interface in: the English catalogue, with its dates in UTC. */
export const ENGLISH = {
  locale: 'en',
  messages,
  formats,
  timeZone: 'UTC',
  // Left alone, the library says what went wrong and draws the key. A test should stop.
  onError(error: Error) {
    throw error
  },
} as const

export const english = (namespace?: string) =>
  createTranslator({ ...ENGLISH, namespace: namespace as Namespace })

/** The message `key`, in English: for a test of something that returns a message's parts. */
export const say = createTranslator(ENGLISH)

export const englishFormatter = () => createFormatter(ENGLISH)
