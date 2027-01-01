import '@testing-library/jest-dom/vitest'
import { vi } from 'vitest'

// jsdom has no `window.matchMedia`. sonner's `<Toaster />` calls it on mount
// to read the system colour-scheme preference, so any test that renders it
// throws `window.matchMedia is not a function` without at least a no-op
// implementation.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })
}

// Both of these only work while Next.js answers a request. A test gets the
// English catalogue from the one, and the other draws its children:
// `src/test/render.tsx` has already put every message within their reach.
vi.mock('next-intl/server', async () => {
  const { english, englishFormatter, ENGLISH } = await import('./src/test/messages')
  return {
    getTranslations: async (namespace?: string) => english(namespace),
    getFormatter: async () => englishFormatter(),
    getMessages: async () => ENGLISH.messages,
    getLocale: async () => ENGLISH.locale,
  }
})
vi.mock('@/i18n/client-messages', () => ({
  ClientMessages: ({ children }: { children: React.ReactNode }) => children,
}))
