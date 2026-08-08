import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const SHELLS = [
  { path: '/dashboard', nav: 'Planner' },
  { path: '/teaching', nav: 'Roster' },
  { path: '/admin', nav: 'Catalog' },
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
 */
async function freezeAnimation(page: Page) {
  await page.addStyleTag({
    content: `*, *::before, *::after {
      transition-duration: 0s !important;
      animation-duration: 0s !important;
    }`,
  })
}

test.describe('application shell', () => {
  for (const shell of SHELLS) {
    for (const size of WIDTHS) {
      for (const theme of ['light', 'dark'] as const) {
        test(`${shell.path} has no accessibility violations — ${size.name}, ${theme}`, async ({
          page,
        }) => {
          await page.setViewportSize({ width: size.width, height: size.height })
          await page.goto(shell.path)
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

  test('redirects the root to the learner dashboard', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/dashboard$/)
  })

  test('each persona route renders its own navigation', async ({ page }) => {
    for (const shell of SHELLS) {
      await page.goto(shell.path)
      // Scoped to the rail, not the whole page: this asserts that the route
      // renders *its own navigation*, and a page is free to link the same
      // destination from its own content. The learner dashboard does exactly
      // that — its header carries a "Planner" button beside "Filters" — so an
      // unscoped query resolves to two elements and fails strict mode without
      // anything being wrong with the navigation the test is named for.
      await expect(
        page
          .getByRole('navigation', { name: 'Primary', exact: true })
          .getByRole('link', { name: shell.nav }),
      ).toBeVisible()
    }
  })

  test('the active tab overhangs the rail rather than being clipped', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/dashboard')
    const overhang = await page.evaluate(() => {
      const current = document.querySelector('nav[aria-label="Primary"] a[aria-current="page"]')
      if (!current) return null
      const tab = getComputedStyle(current, '::before')
      return { right: tab.right, zIndex: tab.zIndex, opacity: tab.opacity }
    })
    expect(overhang).not.toBeNull()
    // A negative `right` is what makes the tab extend past the rail's edge.
    expect(parseFloat(overhang!.right)).toBeLessThan(0)
    expect(overhang!.opacity).toBe('1')
  })

  test('swaps the rail for a bottom bar below the breakpoint', async ({ page }) => {
    await page.goto('/dashboard')
    await page.setViewportSize({ width: 1280, height: 900 })
    // `exact: true` is load-bearing here, not stylistic: Playwright's default
    // name match is substring, and "Primary, compact" contains "Primary".
    // Once the rail is `display:none` below the breakpoint it drops out of
    // the accessibility tree entirely, leaving the compact bar as the only
    // remaining candidate for the un-exact query — so a loose match on
    // "Primary" silently resolves to the bar instead of correctly reporting
    // the rail as gone.
    await expect(page.getByRole('navigation', { name: 'Primary', exact: true })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Primary, compact' })).toBeHidden()

    await page.setViewportSize({ width: 375, height: 812 })
    await expect(page.getByRole('navigation', { name: 'Primary', exact: true })).toBeHidden()
    await expect(page.getByRole('navigation', { name: 'Primary, compact' })).toBeVisible()
  })

  test('never scrolls the page horizontally at 375px', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/dashboard')
    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(overflows).toBe(false)
  })

  test('reaches main content from the skip link by keyboard alone', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/dashboard')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: /skip to main content/i })).toBeFocused()
  })
})
