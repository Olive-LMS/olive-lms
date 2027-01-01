import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test.describe('design system', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/design-system')
  })

  test('renders every icon', async ({ page }) => {
    const icons = page.getByTestId('icon-gallery').locator('svg')
    await expect(icons).toHaveCount(62)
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
    await page.getByRole('button', { name: 'Dark mode' }).click()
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

    await page.getByRole('button', { name: 'Dark mode' }).click()
    const dark = await new AxeBuilder({ page }).analyze()
    expect(dark.violations).toEqual([])
  })
})

interface Motion {
  slot: string
  name: string
  from: string
  to: string
}

/** Records each animation as it starts, with the transform at both of its ends. */
async function recordMotion(page: Page) {
  await page.evaluate(() => {
    const log: Motion[] = []
    Object.assign(window, { motion: log })
    document.addEventListener('animationstart', (event) => {
      const element = event.target as HTMLElement
      for (const animation of element.getAnimations() as CSSAnimation[]) {
        if (animation.animationName !== event.animationName) continue
        const frames = (animation.effect as KeyframeEffect).getKeyframes()
        log.push({
          slot: element.dataset.slot ?? '',
          name: event.animationName,
          from: String(frames[0]?.transform),
          to: String(frames.at(-1)?.transform),
        })
      }
    })
  })
}

function motionOf(page: Page, slot: string): Promise<Motion[]> {
  return page.evaluate(
    (wanted) =>
      (window as unknown as { motion: Motion[] }).motion.filter((entry) => entry.slot === wanted),
    slot,
  )
}

test.describe('panel and menu motion', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/design-system')
    await recordMotion(page)
  })

  for (const surface of [
    { label: 'the sheet', trigger: 'Open panel', role: 'dialog', slot: 'sheet-content' },
    { label: 'a menu', trigger: 'Row options', role: 'menu', slot: 'dropdown-menu-content' },
  ] as const) {
    test(`${surface.label} animates in and out`, async ({ page }) => {
      await page.getByRole('button', { name: surface.trigger }).click()
      await expect.poll(() => motionOf(page, surface.slot)).toHaveLength(1)
      await page
        .getByRole(surface.role)
        .evaluate((element) =>
          Promise.all(element.getAnimations().map((animation) => animation.finished)),
        )
      await page.keyboard.press('Escape')
      await expect(page.getByRole(surface.role)).toBeHidden()

      const [opening, closing] = await motionOf(page, surface.slot)
      expect(opening.name).toBe('enter')
      expect(closing?.name).toBe('exit')
      // Movement, not only a fade: each end away from rest is a real offset or scale.
      expect(opening.from).not.toBe(opening.to)
      expect(closing?.from).not.toBe(closing?.to)
    })

    test(`${surface.label} opens without animating when reduced motion is asked for`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const trigger = page.getByRole('button', { name: surface.trigger })
      await trigger.click()
      await expect(page.getByRole(surface.role)).toBeVisible()
      await expect(page.getByRole(surface.role)).toHaveCSS('animation-name', 'none')
      // The whole page, so the shade behind a sheet counts as well.
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)

      await page.keyboard.press('Escape')
      await expect(page.getByRole(surface.role)).toBeHidden()
      expect(await motionOf(page, surface.slot)).toEqual([])
      // Hover and colour changes are instant too.
      await expect(trigger).toHaveCSS('transition-duration', '0s')
    })
  }
})
