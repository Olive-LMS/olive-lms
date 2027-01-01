import type { Messages } from './catalogue'

/** Makes a key that is not in the catalogue a type error. */
declare module 'next-intl' {
  interface AppConfig {
    Messages: Messages
  }
}
