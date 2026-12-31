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
    // From wherever it is: the place is saved, so an earlier run may have moved it.
    const before = Number(await slider.getAttribute('aria-valuenow'))
    expect(before).toBeGreaterThanOrEqual(1638)
    await slider.focus()
    await page.keyboard.press('ArrowRight')
    await expect(slider).toHaveAttribute('aria-valuenow', String(before + 5))
    // The announced text is the clock reading, not the raw second count.
    await expect(slider).toHaveAttribute('aria-valuetext', /^\d+:\d\d of 1:18:00$/)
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
    // This `.click()` is load-bearing beyond the dismissal it asserts. `Fab`
    // and this strip are both right-anchored at offsets that do not change
    // with the viewport, so the quick-add button overlaps the strip's trailing
    // edge at every width; the strip pads its content clear of it, and if that
    // padding is ever removed Playwright's actionability check fails right
    // here with the FAB reported as intercepting pointer events. Replacing
    // this with `{ force: true }` — or with a non-pointer dismissal — would
    // remove that guard without any assertion changing.
    await strip.getByRole('button', { name: 'Dismiss' }).click()
    await expect(strip).toHaveCount(0)
  })

  test('the continue strip paints a different shadow in each theme', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/dashboard')
    await freezeAnimation(page)
    const shadowOf = () =>
      page.evaluate(() => {
        const strip = document.querySelector('[aria-label="Continue learning"]')
        return strip ? getComputedStyle(strip).boxShadow : null
      })

    // A misspelled utility produces no rule at all rather than an error, so
    // the first assertion is that `shadow-strip` resolves to something.
    const light = await shadowOf()
    expect(light).not.toBeNull()
    expect(light).not.toBe('none')

    await page.evaluate(() => document.documentElement.classList.add('dark'))
    const dark = await shadowOf()
    // A literal rgba() value for the strip's shadow would have no dark
    // value and would paint a light-tuned drop on a dark screen. This is
    // the assertion that would catch that: both halves of the token-based
    // value move — the drop because .dark restates it, the hairline because
    // it reads --border.
    expect(dark).not.toBe(light)
  })

  test('the continue strip leaves the end of the page reachable at 375', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/dashboard')
    await expect(page.getByRole('region', { name: 'Continue learning' })).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))

    // Being in the DOM, visible, and in the accessibility tree says nothing
    // about whether a control can actually be clicked — a fixed bar paints
    // over whatever it covers without any of those changing. Only hit-testing
    // sees it. Below `md` the strip sits 80px up to clear `MobileNav` and
    // stands about 70px tall, which is more than the canvas's own bottom
    // padding reserves, so the strip renders a spacer in normal flow to buy
    // that clearance back. Without it, this page's last link ends up
    // underneath the strip: `elementFromPoint` at its own centre returns the
    // strip rather than the link.
    const blockedBy = await page.evaluate(() => {
      const link = [...document.querySelectorAll('main a')].find(
        (a) => a.textContent?.trim() === 'More activity',
      )
      if (!link) return 'no "More activity" link on the page'
      const box = link.getBoundingClientRect()
      const at = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
      if (at === link || link.contains(at)) return null
      return at?.closest('[aria-label]')?.getAttribute('aria-label') ?? at?.tagName ?? 'something'
    })
    expect(blockedBy).toBeNull()
  })
})
