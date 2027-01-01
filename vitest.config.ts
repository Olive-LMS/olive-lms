import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'node:path'

// The zone of the machine the tests run on, which nothing may depend on: a day is
// worked out in the institution's zone. At UTC a mistake can go unseen, because
// most fixtures are written in UTC and the two agree. So the tests run well behind
// it, and continuous integration runs them again well ahead of it, both in zones
// that change their clocks. `TEST_TIME_ZONE` picks another.
const TZ = process.env.TEST_TIME_ZONE ?? 'America/Los_Angeles'
process.env.TZ = TZ

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    // Query tests start Postgres in process before their first test. That takes
    // about a second, and many times that when every core is starting one.
    hookTimeout: 60_000,
    // `.claude/` can hold other checkouts of this repository.
    exclude: ['**/node_modules/**', '**/e2e/**', '.claude/**'],
    env: { TZ },
  },
  // `import.meta.dirname` (not `__dirname`) so Vite's native ESM config loader
  // doesn't fall back to its deprecated CJS loader and warn on every run.
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
})
