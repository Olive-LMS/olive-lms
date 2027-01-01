import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { availableParallelism } from 'node:os'
import path from 'node:path'

// Every date this app renders is an instant at UTC midnight, and a component
// that resolves such an instant through the runtime's local accessors shows
// the previous day — or the previous month — to every reader west of
// Greenwich. A suite run at UTC cannot see that class of bug: the two answers
// agree, so a wrong reading passes. Pinning a negative offset here makes the
// two disagree on every run, on every contributor's machine and on CI alike,
// so the bug fails a test instead of reaching a reader. `America/Los_Angeles`
// is chosen for the size of the offset (-8/-7) and for observing daylight
// saving, so a date-only value near midnight and an offset that changes
// mid-year are both in play.
process.env.TZ = 'America/Los_Angeles'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    // Query tests start Postgres in process before their first test. That takes
    // about a second, and many times that when every core is starting one.
    hookTimeout: 60_000,
    // Left to itself a run takes every core but one, and several runs on one
    // machine then starve each other until tests time out. The cap only ever
    // lowers that number. `VITEST_MAX_WORKERS` replaces it.
    maxWorkers: Math.max(1, Math.min(4, availableParallelism() - 1)),
    // `.claude/` can hold other checkouts of this repository.
    exclude: ['**/node_modules/**', '**/e2e/**', '.claude/**'],
    env: { TZ: 'America/Los_Angeles' },
  },
  // `import.meta.dirname` (not `__dirname`) so Vite's native ESM config loader
  // doesn't fall back to its deprecated CJS loader and warn on every run.
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
})
