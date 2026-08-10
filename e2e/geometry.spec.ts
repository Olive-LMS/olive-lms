import { test, expect, type Locator } from '@playwright/test'

/**
 * A regression guard for geometry, not a snapshot of it. Fifteen tests:
 * fourteen each pin one or more literal pixel measurements, and the
 * fifteenth pins a fact that isn't a number at all.
 *
 * The first nine cover radii and paddings — the values most exposed to
 * translation error. Four of the radii are easy to
 * mistranslate by token name rather than by pixel value — this app's radius
 * ladder and the design's are offset by one step from `--r-md` upward, so
 * `var(--r-lg)` is 16px, and reading across by name renders 20. The other
 * four radii are values the design writes as literals, with no token name to
 * read across at all, so each has to be checked against this app's own
 * ladder for an exact pixel match rather than approximated to whichever step
 * sits nearest — a literal with no exact match (14px, for instance) stays an
 * arbitrary value instead of being rounded to a close one. Padding carries
 * no ladder or token either, so nothing catches a wrong value except
 * reading the pixels directly. None of this is visible to a jsdom-based unit
 * test: the component suites that cover these files assert structure and
 * text, which a radius cannot disturb, and jsdom applies no stylesheet at
 * all, so a wrong radius or padding value produces no failure there — only a
 * real browser resolves a Tailwind class into a number, which is what this
 * file is for.
 *
 * Five more tests follow, each pinning a fixed pixel size instead of a
 * radius or padding — the day grid's hour spacing, the planner event card's
 * own radius, the gradebook's chain node and score ring diameters, and the
 * notification row's kind circle. They guard against the same exposure as
 * the first nine: nothing about a fixed pixel size makes
 * it immune to the same ladder or literal mistranslation risk, and jsdom is
 * exactly as blind to a correct value as to a wrong one. The last test
 * guards a fact that isn't a number at all: that a two-up planner event's
 * badge row paints nothing past its own week-grid column. `overflow-hidden`
 * on `PlannerEventCard` is what clips it — `event-card.test.tsx` can only
 * see the class, under jsdom, which lays nothing out to be clipped in the
 * first place. `getBoundingClientRect()` alone would be the wrong
 * browser-side check too: it reports a clipped element's full, unclipped
 * layout position, not what a reader actually sees painted, so that test
 * hit-tests a point on the page instead of comparing rectangles.
 *
 * Values are the design's own, in pixels, taken from `screens.css` (or, for
 * the day grid's hour spacing, the source mock's own `HOUR_PX` constant in
 * `screens-more.jsx`) rather than from the classes that currently implement
 * them: an assertion written by reading the class back would agree with
 * whatever value the class happens to carry, including a wrong one, which
 * defeats the purpose of a translation check.
 *
 * Deliberately narrow. Adding every element's geometry would produce a suite
 * that fails on every intentional change and tells no one anything; this
 * covers the values most exposed to translation error, plus the handful more
 * that only a real browser can check at all.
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
    // is no token name to mistranslate here, but nothing else pins the
    // number to 24 either, and the canvas is the largest surface on every
    // learner screen. The corner only exists at and above the breakpoint
    // where the rail is there to punch through it, which is why this runs
    // at 1280.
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
    // rounded to whichever step sits nearest.
    await page.goto('/dashboard')
    expect(
      await px(page.locator('[aria-label="Continue learning"]'), 'border-top-left-radius'),
    ).toBe(14)
  })

  test('a course list row is rounded to 14px', async ({ page }) => {
    // The same literal 14px, on the wrapper that also caps the unit list
    // opening beneath it (`0 0 14px 14px` there).
    await page.goto('/courses')
    const row = page.locator('[data-slot="accordion"]').first()
    expect(await px(row, 'border-top-left-radius')).toBe(14)
    expect(await px(row, 'border-bottom-left-radius')).toBe(14)
  })

  test('the journey card carries its own radius and its three padding values', async ({ page }) => {
    // `.journey-card` is `var(--r-xl)` — 20px in the design's ladder,
    // `rounded-lg` here, not `rounded-xl` (24px). Its padding is 24 top and
    // 28 on the other three sides, not a uniform 24.
    await page.goto('/courses/crs_psy101')
    const card = page.locator('[data-course-id]').locator('xpath=..')
    expect(await px(card, 'border-top-left-radius')).toBe(20)
    expect(await px(card, 'padding-top')).toBe(24)
    expect(await px(card, 'padding-left')).toBe(28)
    expect(await px(card, 'padding-right')).toBe(28)
    expect(await px(card, 'padding-bottom')).toBe(28)
  })

  test('a right-rail card is rounded to 20px', async ({ page }) => {
    // `.right-rail-card` shares `.journey-card`'s `var(--r-xl)`, so it is
    // exposed to the same ladder mistranslation.
    await page.goto('/courses/crs_psy101')
    const rail = page.getByRole('heading', { level: 2, name: 'Teamwork' }).locator('xpath=..')
    expect(await px(rail, 'border-top-left-radius')).toBe(20)
  })

  test('a teamwork row is rounded to 12px', async ({ page }) => {
    // `.rr-item` is a literal 12px — `rounded-sm` here, not `rounded-lg`
    // (20px).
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
    // `rounded-lg` (20px). `.journey .detail-row` needs a 12px bottom
    // padding; without it, the card sits flush against the next unit's node
    // instead of the gap the design gives it. Both are on the same two
    // elements, so they are asserted together.
    await page.goto('/courses/crs_psy101')
    const card = page.getByTestId('unit-detail')
    expect(await px(card, 'border-top-left-radius')).toBe(16)
    expect(await px(card.locator('xpath=..'), 'padding-bottom')).toBe(12)
  })

  test("both journey caps pad their label to the design's 5px", async ({ page }) => {
    // `.cap-label`'s padding is a literal `5px 12px`. No Tailwind step lands
    // on 5 — `py-1.5` is 6 — so it stays an arbitrary value. Both caps share
    // one component, so asserting each of them is what catches a caller
    // overriding the padding for one and not the other through
    // `labelClassName`.
    await page.goto('/courses/crs_psy101')
    for (const label of ['Course complete', 'Course start']) {
      const cap = page.getByText(label, { exact: true })
      expect(await px(cap, 'padding-top'), label).toBe(5)
      expect(await px(cap, 'padding-bottom'), label).toBe(5)
    }
  })

  test("the day grid's hour spacing is 80px", async ({ page }) => {
    // `HOUR_PX` in the source design (`screens-more.jsx`) — 80px between one
    // hour label and the next — reproduced as `DAY_WINDOW.hourPx`
    // (`src/server/queries/planner.ts`). No unit test can see it: every
    // `hour.topPx` is arithmetic `layoutDayEvents`/`getPlanner` already
    // cover, but nothing under `jsdom` lays the labels out on a page for a
    // pixel gap between two of them to exist at all.
    await page.goto('/planner')
    const dayEvents = page.locator('[data-day-events]')
    const first = await dayEvents.getByText('08am', { exact: true }).boundingBox()
    const second = await dayEvents.getByText('09am', { exact: true }).boundingBox()
    expect(first).not.toBeNull()
    expect(second).not.toBeNull()
    expect(second!.y - first!.y).toBe(80)
  })

  test('an event card is rounded to 16px', async ({ page }) => {
    // `.event`'s radius is the design's own `var(--r-lg)` — 16px on its
    // ladder, this app's `rounded-md`, the same re-derivation
    // `PlannerEventCard`'s own comment carries out. Asserted across every
    // card on the day so a caller overriding one event's radius can't hide
    // behind the others staying correct.
    await page.goto('/planner')
    const radii = await page
      .locator('[data-day-events] a')
      .evaluateAll((cards) =>
        cards.map((card) => parseFloat(getComputedStyle(card).borderTopLeftRadius)),
      )
    expect(radii.length).toBeGreaterThan(0)
    expect(radii.every((r) => r === 16)).toBe(true)
  })

  test('a chain node is 32px across', async ({ page }) => {
    // `.progress-chain .node` is a literal `width: 32px; height: 32px` in
    // the design — reproduced as `ChainNodeDot`'s `size-8`. Scoped to the
    // `aria-label`-carrying `<li>` each node sits inside, not any `span` on
    // the page, so a stray decoration elsewhere with the same class can't
    // be mistaken for one of the chain's own nodes.
    await page.goto('/grades')
    const widths = await page
      .locator('li[aria-label^="Unit "] > span')
      .evaluateAll((nodes) => nodes.map((n) => parseFloat(getComputedStyle(n).width)))
    expect(widths.length).toBeGreaterThan(0)
    expect(widths.every((w) => w === 32)).toBe(true)
  })

  test('a score ring is 76px across', async ({ page }) => {
    // `.score-ring` is a literal `width: 76px; height: 76px` in the design —
    // reproduced as `ScoreRing`'s `size-[76px]`. Both rings the gradebook
    // renders share the one component, so each is checked by its own
    // `role="group"` name rather than trusting one to stand in for the
    // other.
    await page.goto('/grades')
    for (const label of ['Course status', 'Course grade']) {
      const ring = page.getByRole('group', { name: label })
      expect(await px(ring, 'width'), label).toBe(76)
      expect(await px(ring, 'height'), label).toBe(76)
    }
  })

  test("a notification's kind circle is 36px across", async ({ page }) => {
    // `.notif .ic-circle` is a literal `width: 36px; height: 36px` in the
    // design — reproduced as `NotificationRow`'s `size-9`. Selected as the
    // link's first child, the same hook `notification-row.test.tsx` already
    // keys off, so the trailing unread-wash overlay (also `aria-hidden`,
    // but last, not first) can't be mistaken for the circle.
    await page.goto('/notifications')
    const widths = await page
      .locator('main a > span:first-child')
      .evaluateAll((circles) => circles.map((c) => parseFloat(getComputedStyle(c).width)))
    expect(widths.length).toBeGreaterThan(0)
    expect(widths.every((w) => w === 36)).toBe(true)
  })

  test('an event in a week-grid column paints nothing outside that column', async ({ page }) => {
    // The week grid's Wednesday column (`data-week-day-events="2026-05-20"`)
    // holds the day's one real collision — `activity.ts`'s own comment names
    // it — split into two ~76px cards. The right-hand one shares its own
    // right edge with the day column's, so an overflowing badge row bleeds
    // past the column itself, into Thursday, rather than merely into its
    // sibling card. `overflow-hidden` on `PlannerEventCard` clips it; the
    // class's presence is all `event-card.test.tsx` can see under jsdom,
    // which lays nothing out at all.
    await page.goto('/planner?view=week')
    const column = page.locator('[data-week-day-events="2026-05-20"]')
    const columnBox = (await column.boundingBox())!
    const columnRight = columnBox.x + columnBox.width

    const card = column.locator('a', { hasText: 'Case Studies in Early Intervention' })
    const badge = card.getByText('Lecture', { exact: true })
    const badgeBox = await badge.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return { right: r.right, midY: r.top + r.height / 2 }
    })

    // `getBoundingClientRect()` reports the badge's laid-out position, which
    // `overflow-hidden` on an ancestor never moves — only what gets painted.
    // This is what proves the row actually has somewhere to escape to: if it
    // didn't reach past the column at all, the paint check below would pass
    // whether or not clipping worked.
    expect(badgeBox.right - columnRight).toBeGreaterThan(10)

    // What a reader actually sees at a point inside that unclipped rect, a
    // few pixels past the column's own edge: `elementFromPoint` hit-tests
    // real paint, the way `journey.spec.ts`'s own "reachable at 375" test
    // already does, rather than trusting a rect a clipped ancestor can't move.
    const paintsPastItsColumn = await card.evaluate(
      (cardEl, point) => {
        const hit = document.elementFromPoint(point.x, point.y)
        return hit === cardEl || cardEl.contains(hit)
      },
      { x: columnRight + 4, y: badgeBox.midY },
    )
    expect(paintsPastItsColumn).toBe(false)
  })
})
