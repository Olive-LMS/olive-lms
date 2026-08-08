import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const SCREENS = [
  { name: 'dashboard', path: '/dashboard' },
  { name: 'courses', path: '/courses' },
  { name: 'course detail', path: '/courses/crs_psy101' },
  {
    name: 'lesson',
    path: '/courses/crs_psy101/units/unit_psy101_6/lessons/lsn_psy101_6_2',
  },
] as const

const WIDTHS = [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'mobile', width: 375, height: 812 },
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

test.describe('the course journey screens', () => {
  for (const screen of SCREENS) {
    for (const size of WIDTHS) {
      for (const theme of ['light', 'dark'] as const) {
        test(`${screen.name} has no accessibility violations — ${size.name}, ${theme}`, async ({
          page,
        }) => {
          await page.setViewportSize({ width: size.width, height: size.height })
          await page.goto(screen.path)
          await freezeAnimation(page)
          if (theme === 'dark') {
            await page.evaluate(() => document.documentElement.classList.add('dark'))
          }
          const results = await new AxeBuilder({ page }).analyze()
          expect(results.violations).toEqual([])
        })
      }
    }
  }

  test('climbs: the highest unit sits above unit one', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/courses/crs_psy101')
    const labels = await page
      .locator('[data-course-id] > ul > li')
      .evaluateAll((items) => items.map((item) => item.getAttribute('aria-label') ?? ''))
    expect(labels).toHaveLength(8)
    // Reading top to bottom, the ordinals descend: the summit is at the top.
    const ordinals = labels.map((label) => Number(label.match(/^Unit (\d+),/)?.[1]))
    expect(ordinals).toEqual([8, 7, 6, 5, 4, 3, 2, 1])
    expect(labels[0]).toContain('Final Exam')
    expect(labels[7]).toContain('The History and Methods of Psychology')
  })

  test("the current unit's Start link opens that unit's next lesson", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/courses/crs_psy101')
    await page.getByRole('link', { name: 'Start' }).click()
    await expect(page).toHaveURL('/courses/crs_psy101/units/unit_psy101_6/lessons/lsn_psy101_6_2')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Introduction to Psychology' }),
    ).toBeVisible()
  })

  test('the seek rail moves on ArrowRight', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/courses/crs_psy101/units/unit_psy101_6/lessons/lsn_psy101_6_2')
    const slider = page.getByRole('slider', { name: 'Video progress' })
    await expect(slider).toHaveAttribute('aria-valuenow', '1638')
    await slider.focus()
    await page.keyboard.press('ArrowRight')
    await expect(slider).toHaveAttribute('aria-valuenow', '1643')
    // The announced text is the clock reading, not the raw second count.
    await expect(slider).toHaveAttribute('aria-valuetext', '27:23 of 1:18:00')
  })

  test('expanding a course row reveals its units', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/courses')
    const panel = page.getByRole('tabpanel', { name: 'All courses' })
    // Radix unmounts a collapsed AccordionContent entirely, so the unit is not
    // merely hidden before the click — it is not in the document at all.
    await expect(panel.getByText('Early intervention in Psychotherapy')).toHaveCount(0)
    await panel.getByRole('button', { name: /Psychology 101/ }).click()
    await expect(panel.getByText('Early intervention in Psychotherapy')).toBeVisible()
  })

  test('the continue strip dismisses', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/dashboard')
    const strip = page.getByRole('region', { name: 'Continue learning' })
    await expect(strip).toBeVisible()
    await strip.getByRole('button', { name: 'Dismiss' }).click()
    await expect(strip).toHaveCount(0)
  })
})
