import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

/**
 * The gradebook's weeks share one `Accordion` root — see `grade-week.tsx`'s
 * own doc comment — specifically so Radix's roving tabindex, the ARIA APG
 * accordion pattern's arrow-key and Home/End navigation across a set of
 * headers, works across the whole week list. A private root per week reads
 * identically in a static render and under jsdom, where nothing exercises
 * Radix's own keyboard wiring; only a real browser, with real focus and real
 * keydown handling, tells the two apart, which is what this file is for.
 */
test.describe('the gradebook week accordion', () => {
  test('arrow keys and Home/End move focus across week headers', async ({ page }) => {
    await page.goto('/grades')
    const triggers = page.getByRole('button', { name: /^Week \d+/ })
    const count = await triggers.count()
    expect(count).toBeGreaterThan(1)

    await triggers.first().focus()
    await expect(triggers.first()).toBeFocused()

    await page.keyboard.press('ArrowDown')
    await expect(triggers.nth(1)).toBeFocused()

    await page.keyboard.press('End')
    await expect(triggers.last()).toBeFocused()

    await page.keyboard.press('Home')
    await expect(triggers.first()).toBeFocused()
  })
})

test("a course's Grade book tab opens that course's marks", async ({ page }) => {
  // Not the course `/grades` opens on by itself, so a link that drops the course
  // lands on another one's marks.
  await page.goto('/courses/crs_soc101')
  await page
    .getByRole('navigation', { name: 'Course sections' })
    .getByRole('link', { name: 'Grade book' })
    .click()

  await expect(page).toHaveURL(/\/grades\?course=crs_soc101$/)
  await expect(
    page.getByRole('navigation', { name: 'Courses' }).locator('[aria-current="page"]'),
  ).toHaveText('SOC101')
  await expect(page.getByRole('cell', { name: '179', exact: true })).toBeVisible()
})

const SCANS = [
  // Donna's default course (PSY101) — marked, non-empty weeks, a passing and
  // a failing badge both on screen.
  { name: 'a course with marks', path: '/grades' },
  // PHY101 has no grade categories at all for her: an em-dash grade and no
  // week list — `gradebook.test.ts`'s own "shows an em-dash for a course
  // with nothing graded" pins the same fact at the data layer.
  { name: 'a course without marks', path: '/grades?course=crs_phy101' },
] as const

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

test.describe('the gradebook screen', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
  })

  for (const scan of SCANS) {
    for (const theme of ['light', 'dark'] as const) {
      test(`${scan.name} has no accessibility violations — ${theme}`, async ({ page }) => {
        await page.goto(scan.path)
        await freezeAnimation(page)
        if (theme === 'dark') {
          await page.evaluate(() => document.documentElement.classList.add('dark'))
        }
        const results = await new AxeBuilder({ page }).analyze()
        expect(results.violations).toEqual([])
      })
    }
  }
})
