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

/**
 * A second server, whose database has no accounts in it. `/setup` closes for
 * good at the first one, so it cannot be opened on the server above.
 */
export const EMPTY_INSTALLATION = (() => {
  const port = PORT + 1000
  const empty = new URL(database)
  empty.pathname = `${database.pathname}_empty`
  return {
    port,
    url: `http://localhost:${port}`,
    databaseUrl: empty.href,
    setupToken: 'browser-tests-only-setup-token',
  }
})()

/**
 * A third server, whose institution works in a pseudo-locale and has its content
 * in Greek. `e2e/pseudo-locale.ts` says what that shows.
 */
export const PSEUDO_INSTALLATION = (() => {
  const port = PORT + 2000
  const pseudo = new URL(database)
  pseudo.pathname = `${database.pathname}_pseudo`
  return { port, url: `http://localhost:${port}`, databaseUrl: pseudo.href, locale: 'ar-XB' }
})()

const CI = Boolean(process.env.CI)

/** The demo's own Wednesday, so the screens show the dates the tests name. */
const DEMO_NOW = '2026-05-20T10:00:00.000Z'

const SERVER_ENV = {
  TZ: TIME_ZONE,
  STORAGE_PROVIDER: 'disk',
  STORAGE_DIR: './storage/e2e',
  AUTH_SECRET: 'browser-tests-only-secret-never-deployed',
}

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
  // Started one after the other, so the others find the build the first one made.
  webServer: [
    {
      // Several machines sharing one run are each given the finished build.
      command: process.env.E2E_PREBUILT ? 'pnpm e2e:serve' : 'pnpm build && pnpm e2e:serve',
      url: `${APP_URL}/sign-in`,
      reuseExistingServer: !CI,
      timeout: 240_000,
      env: {
        ...SERVER_ENV,
        PORT: String(PORT),
        APP_URL,
        DATABASE_URL: database.href,
        OLIVE_NOW: DEMO_NOW,
      },
    },
    {
      command: 'pnpm e2e:serve-empty',
      url: `${EMPTY_INSTALLATION.url}/sign-in`,
      reuseExistingServer: !CI,
      timeout: 60_000,
      env: {
        ...SERVER_ENV,
        PORT: String(EMPTY_INSTALLATION.port),
        APP_URL: EMPTY_INSTALLATION.url,
        DATABASE_URL: EMPTY_INSTALLATION.databaseUrl,
        SETUP_TOKEN: EMPTY_INSTALLATION.setupToken,
      },
    },
    {
      command: 'pnpm e2e:serve-pseudo',
      url: `${PSEUDO_INSTALLATION.url}/sign-in`,
      reuseExistingServer: !CI,
      timeout: 60_000,
      env: {
        ...SERVER_ENV,
        PORT: String(PSEUDO_INSTALLATION.port),
        APP_URL: PSEUDO_INSTALLATION.url,
        DATABASE_URL: PSEUDO_INSTALLATION.databaseUrl,
        PSEUDO_LOCALE: PSEUDO_INSTALLATION.locale,
        OLIVE_NOW: DEMO_NOW,
      },
    },
  ],
})
