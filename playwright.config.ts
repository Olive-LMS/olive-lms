import { defineConfig } from '@playwright/test'
import { stateFor } from './e2e/accounts'

/**
 * The same negative offset `vitest.config.ts` pins, for the same reason: a
 * date-only value rendered through a local-timezone accessor reads as the
 * previous day west of Greenwich, and a run at UTC cannot tell that apart
 * from a correct one. `timezoneId` sets the browser context's zone, `TZ` sets
 * the Next server's — this app renders dates on both sides, so pinning only
 * one would leave the other free to drift with whatever machine runs the
 * suite.
 */
const TIME_ZONE = 'America/Los_Angeles'

/**
 * Apart from the development server's port, so a run never tests whatever is
 * open there. `E2E_PORT` moves a run to another port and database, so that two
 * checkouts on one machine can run at once.
 */
const PORT = Number(process.env.E2E_PORT ?? 3100)
const APP_URL = `http://localhost:${PORT}`

/**
 * A database of its own, on whichever server development uses. Every run
 * reloads the demo data into it.
 */
const database = new URL(process.env.DATABASE_URL ?? 'postgres://olive:olive@localhost:5433/olive')
database.pathname = PORT === 3100 ? '/olive_e2e' : `/olive_e2e_${PORT}`

const CI = Boolean(process.env.CI)

export default defineConfig({
  testDir: './e2e',
  // A `.only` left in would quietly skip every other test.
  forbidOnly: CI,
  reporter: CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: APP_URL, timezoneId: TIME_ZONE, trace: CI ? 'retain-on-failure' : 'off' },
  projects: [
    { name: 'accounts', testMatch: /accounts\.setup\.ts/ },
    { name: 'chromium', dependencies: ['accounts'], use: { storageState: stateFor('learner') } },
  ],
  webServer: {
    // Several machines sharing one run are each given the finished build.
    command: process.env.E2E_PREBUILT ? 'pnpm e2e:serve' : 'pnpm build && pnpm e2e:serve',
    url: `${APP_URL}/sign-in`,
    reuseExistingServer: !CI,
    timeout: 240_000,
    env: {
      TZ: TIME_ZONE,
      PORT: String(PORT),
      APP_URL,
      DATABASE_URL: database.href,
      STORAGE_PROVIDER: 'disk',
      STORAGE_DIR: './storage/e2e',
      AUTH_SECRET: 'browser-tests-only-secret-never-deployed',
      // The demo's own Wednesday, so the screens show the dates the tests name.
      OLIVE_NOW: '2026-05-20T10:00:00.000Z',
    },
  },
})
