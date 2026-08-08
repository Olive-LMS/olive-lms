import { test, expect, type Locator } from '@playwright/test'

/**
 * A regression guard for geometry, not a snapshot of it.
 *
 * Every value asserted here was wrong once. Eleven of them: eight radii and
 * three paddings. Four of the radii were translated from the source design by token
 * name rather than by pixel value — this app's radius ladder and the design's
 * are offset by one step from `--r-md` upward, so `var(--r-lg)` is 16px and
 * reading across by name renders 20. The other four are values the design
 * writes as literals, mapped to whichever token here looked nearest instead
 * of to the number. The two paddings were simply never measured.
 * Every one of them shipped past a green suite: no test anywhere in `src/` or
 * `e2e/` read `borderRadius` or a padding, and the component suites that cover
 * these files assert structure and text, which a radius cannot disturb.
 * jsdom applies no stylesheet at all, so the unit suite is not where this can
 * live — only a real browser resolves a Tailwind class into a number.
 *
 * Values are the design's own, in pixels, taken from `screens.css` rather than
 * from the classes that currently implement them: an assertion written by
 * reading the class back would agree with any value the class happened to
 * carry, including a wrong one, which is precisely how these got here.
 *
 * Deliberately narrow. Adding every element's geometry would produce a suite
 * that fails on every intentional change and tells no one anything; this
 * covers the values a hand-comparison had to catch once already.
 */

/** `getComputedStyle`'s reading of one property, as a number of pixels. */
async function px(locator: Locator, property: string): Promise<number> {
  return locator.evaluate(
    (el, prop) => parseFloat(getComputedStyle(el).getPropertyValue(prop)),
    property,
  )
}

test.describe('geometry the design specifies', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
  })

  test('the content canvas is rounded to 24px at its inner corner', async ({ page }) => {
    // `.canvas`'s own rule is a literal `border-radius: 24px 0 0 0` — there
    // was no token name to mistranslate here, the number was just never
    // checked, and the canvas is the largest surface on every learner screen.
    // The corner only exists at and above the breakpoint where the rail is
    // there to punch through it, which is why this runs at 1280.
    await page.goto('/dashboard')
    const canvas = page.locator('main > div')
    expect(await px(canvas, 'border-top-left-radius')).toBe(24)
    expect(await px(canvas, 'border-top-right-radius')).toBe(0)
  })

  test('a scheduled lesson card is rounded to 16px', async ({ page }) => {
    // `.lesson-card`'s radius is `var(--r-lg)` — 16px in the design's ladder,
    // `rounded-md` here. `rounded-lg` renders 20px, which is indistinguishable
    // from the `Card` surface the cards sit inside. Asserted across every card
    // on the page so the two variants cannot drift from each other.
    await page.goto('/dashboard')
    const radii = await page
      .locator('main a[aria-label^="Lesson "]')
      .evaluateAll((cards) =>
        cards.map((card) => parseFloat(getComputedStyle(card).borderTopLeftRadius)),
      )
    expect(radii.length).toBeGreaterThan(0)
    expect(radii.every((r) => r === 16)).toBe(true)
  })

  test('the continue strip is rounded to 14px', async ({ page }) => {
    // A literal 14px in the design, with no rung on this app's ladder (8, 12,
    // 16, 20, 24, 28, 32), so it stays an arbitrary value rather than being
    // rounded to whichever step sits nearest. It rendered at 28 before.
    await page.goto('/dashboard')
    expect(await px(page.locator('[aria-label="Continue learning"]'), 'border-top-left-radius')).toBe(14)
  })

  test('a course list row is rounded to 14px', async ({ page }) => {
    // The same literal 14px, on the wrapper that also caps the unit list
    // opening beneath it (`0 0 14px 14px` there). It rendered at 20 before.
    await page.goto('/courses')
    const row = page.locator('[data-slot="accordion"]').first()
    expect(await px(row, 'border-top-left-radius')).toBe(14)
    expect(await px(row, 'border-bottom-left-radius')).toBe(14)
  })

  test('the journey card carries its own radius and its three padding values', async ({ page }) => {
    // `.journey-card` is `var(--r-xl)` — 20px in the design's ladder,
    // `rounded-lg` here, not `rounded-xl` (24px). Its padding is 24 top and
    // 28 on the other three sides, not the uniform 24 it was built with.
    await page.goto('/courses/crs_psy101')
    const card = page.locator('[data-course-id]').locator('xpath=..')
    expect(await px(card, 'border-top-left-radius')).toBe(20)
    expect(await px(card, 'padding-top')).toBe(24)
    expect(await px(card, 'padding-left')).toBe(28)
    expect(await px(card, 'padding-right')).toBe(28)
    expect(await px(card, 'padding-bottom')).toBe(28)
  })

  test('a right-rail card is rounded to 20px', async ({ page }) => {
    // `.right-rail-card` shares `.journey-card`'s `var(--r-xl)`, so it shared
    // the mistranslation too and rendered at 24.
    await page.goto('/courses/crs_psy101')
    const rail = page.getByRole('heading', { level: 2, name: 'Teamwork' }).locator('xpath=..')
    expect(await px(rail, 'border-top-left-radius')).toBe(20)
  })

  test('a teamwork row is rounded to 12px', async ({ page }) => {
    // `.rr-item` is a literal 12px — `rounded-sm` here, not `rounded-lg`
    // (20px), which is what it rendered at.
    await page.goto('/courses/crs_psy101')
    const item = page
      .getByRole('heading', { level: 2, name: 'Teamwork' })
      .locator('xpath=..')
      .getByRole('listitem')
      .first()
    expect(await px(item, 'border-top-left-radius')).toBe(12)
  })

  test("the current unit's detail card is rounded to 16px and clears the node below it", async ({
    page,
  }) => {
    // `.detail-card` is `var(--r-lg)` — 16px, `rounded-md` here, not
    // `rounded-lg` (20px). And `.journey .detail-row`'s 12px bottom padding
    // was missing outright, which left the card flush against the next unit's
    // node instead of the gap the design gives it. Both are on the same two
    // elements, so they are asserted together.
    await page.goto('/courses/crs_psy101')
    const card = page.getByTestId('unit-detail')
    expect(await px(card, 'border-top-left-radius')).toBe(16)
    expect(await px(card.locator('xpath=..'), 'padding-bottom')).toBe(12)
  })

  test("both journey caps pad their label to the design's 5px", async ({ page }) => {
    // `.cap-label`'s padding is a literal `5px 12px`. No Tailwind step lands
    // on 5 — `py-1.5` is 6 — so it stays an arbitrary value, and it rendered
    // at 6 before. Both caps share one component, so asserting each of them
    // is what catches a caller overriding the padding for one and not the
    // other through `labelClassName`.
    await page.goto('/courses/crs_psy101')
    for (const label of ['Course complete', 'Course start']) {
      const cap = page.getByText(label, { exact: true })
      expect(await px(cap, 'padding-top'), label).toBe(5)
      expect(await px(cap, 'padding-bottom'), label).toBe(5)
    }
  })
})
