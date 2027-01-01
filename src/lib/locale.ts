/**
 * Whether `name` is a zone this server can reckon time in.
 *
 * Asked of the runtime rather than looked up in `timeZoneNames`, which leaves
 * out names in everyday use: it lists `Asia/Calcutta` and not `Asia/Kolkata`.
 * The runtime also takes an offset, such as `+04:00`, which is not a zone: it
 * cannot say when the clocks change.
 */
export function isTimeZone(name: string): boolean {
  if (/^[+-]/.test(name)) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: name })
    return true
  } catch {
    return false
  }
}

/** One name for each zone, to choose from. The runtime's own list has no `UTC`. */
export function timeZoneNames(): string[] {
  return ['UTC', ...Intl.supportedValuesOf('timeZone').filter((name) => name !== 'UTC')]
}

/** `EN-gb` → `en-GB`. Null for a tag that is malformed or names a language the runtime lacks. */
export function canonicalLocale(tag: string): string | null {
  try {
    return Intl.DateTimeFormat.supportedLocalesOf(tag.trim())[0] ?? null
  } catch {
    return null
  }
}

/** `getTextInfo` is in the runtime and not yet in TypeScript's own types. */
type TextInfo = { getTextInfo(): { direction: 'ltr' | 'rtl' } }

/** Which way a locale is written: `rtl` for Arabic, Hebrew, Persian and Urdu. */
export function directionOf(locale: string): 'ltr' | 'rtl' {
  return (new Intl.Locale(locale) as Intl.Locale & TextInfo).getTextInfo().direction
}
