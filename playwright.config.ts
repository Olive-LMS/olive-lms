import { defineConfig } from '@playwright/test'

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

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://localhost:3000', timezoneId: TIME_ZONE },
  webServer: {
    command: 'pnpm build && pnpm start',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { TZ: TIME_ZONE },
  },
})
