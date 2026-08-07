import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test.describe('design system', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/design-system')
  })

  test('renders every icon in the handoff set', async ({ page }) => {
    const icons = page.getByTestId('icon-gallery').locator('svg')
    await expect(icons).toHaveCount(50)
  })

  test('renders both milestone illustrations', async ({ page }) => {
    await expect(page.getByTestId('illustration-summit')).toBeVisible()
    await expect(page.getByTestId('illustration-start')).toBeVisible()
  })

  test('renders the olive button in the text-safe brand green', async ({ page }) => {
    // #178654 — the semantic --primary, not the raw --olive #51B688, which
    // is 2.50:1 against white and reserved for surfaces carrying no text.
    const button = page.getByTestId('button-olive')
    await expect(button).toHaveCSS('background-color', 'rgb(23, 134, 84)')
  })

  test('switches to a dark surface when dark mode is toggled', async ({ page }) => {
    const body = page.locator('body')
    await expect(body).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await page.getByRole('button', { name: 'Toggle dark mode' }).click()
    await expect(body).toHaveCSS('background-color', 'rgb(15, 17, 23)')
  })

  test('has no detectable accessibility violations in either theme', async ({ page }) => {
    // Button variants transition background-color over 150ms (see
    // buttonVariants in src/components/ui/button.tsx), and the dark-mode
    // toggle below changes that property, so scanning right after the
    // click can catch an in-flight animation frame — a colour interpolated
    // between the light and dark token values, not either real one —
    // producing a false-positive contrast violation. A fixed sleep isn't a
    // reliable fix: the transition isn't guaranteed to finish within any
    // particular delay on a loaded runner. Disabling transitions and
    // animations removes the race regardless of machine speed, without
    // coupling the test to any particular resting colour — but only if
    // it's in place *before* the property change that would otherwise
    // start one: once a transition has begun, changing its duration
    // doesn't affect the transition already in flight.
    await page.addStyleTag({
      content: `*, *::before, *::after {
        transition-duration: 0s !important;
        animation-duration: 0s !important;
      }`,
    })

    const light = await new AxeBuilder({ page }).analyze()
    expect(light.violations).toEqual([])

    await page.getByRole('button', { name: 'Toggle dark mode' }).click()
    const dark = await new AxeBuilder({ page }).analyze()
    expect(dark.violations).toEqual([])
  })
})
