import en from './messages/en'
import { pseudoLocalize } from './pseudo'

export type Messages = typeof en
export type Namespace = keyof Messages

/** By language. One catalogue serves every region that speaks it. */
const CATALOGUES: Readonly<Record<string, Messages>> = { en }

/** What the interface is written in where the institution's own language has no catalogue. */
export const FALLBACK_LOCALE = 'en'

/** `en-XA` reads left to right, `ar-XB` right to left. Neither is anybody's language. */
const PSEUDO_LOCALES: readonly string[] = ['en-XA', 'ar-XB']
let pseudo: Messages | undefined

/**
 * The messages for an institution's locale, and the locale to format them in.
 *
 * The two go together. A plural picked by the rules of one language out of a
 * sentence in another comes out wrong, so an institution whose language has no
 * catalogue gets English words with English plurals and numbers.
 */
export function catalogueFor(locale: string): { locale: string; messages: Messages } {
  if (PSEUDO_LOCALES.includes(locale)) {
    return { locale: FALLBACK_LOCALE, messages: (pseudo ??= pseudoLocalize(en)) }
  }
  const messages = CATALOGUES[new Intl.Locale(locale).language]
  return messages ? { locale, messages } : { locale: FALLBACK_LOCALE, messages: en }
}
