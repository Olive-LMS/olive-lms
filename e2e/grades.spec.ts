import { test, expect } from '@playwright/test'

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
