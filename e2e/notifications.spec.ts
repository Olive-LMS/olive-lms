import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

/**
 * Transitions interpolate colours between the light and dark token values, so
 * a scan taken mid-transition sees a colour that is neither — a false contrast
 * violation. This must be injected before the class change that would start
 * one: changing a duration does not affect a transition already in flight.
 *
 * Kept identical to `shell.spec.ts`'s own helper rather than imported from it:
 * a spec file that exports turns into a module Playwright still collects as a
 * test file, and the duplication is four lines against a shared-helper module
 * neither file otherwise needs.
 */
async function freezeAnimation(page: Page) {
  await page.addStyleTag({
    content: `*, *::before, *::after {
      transition-duration: 0s !important;
      animation-duration: 0s !important;
    }`,
  })
}

test.describe('the notifications screen', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`the populated list has no accessibility violations — ${theme}`, async ({ page }) => {
      await page.goto('/notifications')
      await freezeAnimation(page)
      if (theme === 'dark') {
        await page.evaluate(() => document.documentElement.classList.add('dark'))
      }
      const results = await new AxeBuilder({ page }).analyze()
      expect(results.violations).toEqual([])
    })
  }
})
