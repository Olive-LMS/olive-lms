import type { Messages } from './catalogue'
import type { formats } from './formats'

/** Makes a key that is not in the catalogue a type error, and so a format that `formats.ts` does not have. */
declare module 'next-intl' {
  interface AppConfig {
    Messages: Messages
    Formats: typeof formats
  }
}
