import '@testing-library/jest-dom/vitest'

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
