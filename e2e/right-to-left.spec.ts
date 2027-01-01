import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { PSEUDO_INSTALLATION } from '../playwright.config'
import { pseudoLocalize } from '../src/i18n/pseudo'
import { ACCOUNTS, PASSWORD, SIGNED_OUT, type Account } from './accounts'

/**
 * The shell and its screens for an institution whose language is written from
 * right to left. Every box has to be where its reflection in a mirror would be.
 */

test.use({ baseURL: PSEUDO_INSTALLATION.url, storageState: SIGNED_OUT })

const COURSE = '/courses/crs_psy101'
const LESSON = `${COURSE}/units/unit_psy101_6/lessons/lsn_psy101_6_2`

const DESKTOP = { name: 'desktop', width: 1280, height: 900 }
const MOBILE = { name: 'mobile', width: 375, height: 812 }
const WIDTHS = [DESKTOP, MOBILE]

const SCREENS: readonly [Account, string, typeof WIDTHS][] = [
  ['learner', '/dashboard', WIDTHS],
  ['learner', COURSE, WIDTHS],
  ['learner', LESSON, WIDTHS],
  ['learner', '/planner', WIDTHS],
  ['learner', '/planner?view=week', WIDTHS],
  // Its row of courses is wider than a phone in either direction.
  ['learner', '/grades', [DESKTOP]],
  ['educator', '/teaching', WIDTHS],
  ['admin', '/admin', WIDTHS],
]

/** What the English catalogue's `text` is called on this server. */
const accented = (text: string) => pseudoLocalize({ text }).text

/** A page for each person this file signs in as. Once each: an address may only try so often. */
const pages = new Map<Account, Page>()
test.beforeAll(async ({ browser }) => {
  for (const account of ['learner', 'educator', 'admin'] as const) {
    const context = await browser.newContext({ baseURL: PSEUDO_INSTALLATION.url })
    const page = await context.newPage()
    await page.goto('/sign-in')
    await page.getByLabel('Email').fill(ACCOUNTS[account])
    await page.getByLabel('Password').fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('banner')).toBeVisible()
    pages.set(account, page)
  }
})
test.afterAll(async () => {
  for (const page of pages.values()) await page.context().close()
})

/** Opens `path` with nothing moving: a box on its way somewhere is in neither place. */
async function open(account: Account, path: string, size: { width: number; height: number }) {
  const page = pages.get(account)!
  await page.setViewportSize({ width: size.width, height: size.height })
  const response = await page.goto(path)
  expect(response!.status(), path).toBe(200)
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await page.addStyleTag({
    content: `*, *::before, *::after {
      transition-duration: 0s !important;
      animation-duration: 0s !important;
    }`,
  })
  await page.evaluate(() => document.fonts.ready)
  return page
}

/**
 * Boxes that are not at the mirror image of where they are with the same page
 * turned to read from left to right.
 *
 * Words inside a line are not boxes here: where each falls depends on the letters
 * in it. Nor is what is inside something that reads from left to right whatever the
 * language, though that thing itself is.
 */
function unmirrored(page: Page) {
  return page.evaluate(() => {
    const LEEWAY = 1
    const elements = [...document.body.querySelectorAll('*')].filter((element) => {
      const { display } = getComputedStyle(element)
      return (
        display !== 'inline' &&
        display !== 'none' &&
        display !== 'contents' &&
        !element.parentElement!.closest('svg, [dir="ltr"]')
      )
    })
    const sides = () =>
      elements.map((element) => {
        const { left, right, width } = element.getBoundingClientRect()
        return { left, right, width }
      })
    const turned = [...document.querySelectorAll('[dir="rtl"]')]
    const mirrored = sides()
    for (const element of turned) element.setAttribute('dir', 'ltr')
    const plain = sides()
    for (const element of turned) element.setAttribute('dir', 'rtl')

    const screen = document.documentElement.clientWidth
    return elements.flatMap((element, index) => {
      const here = mirrored[index]!
      const there = plain[index]!
      if (here.width === 0 && there.width === 0) return []
      const isReflected =
        Math.abs(here.left - (screen - there.right)) <= LEEWAY &&
        Math.abs(here.right - (screen - there.left)) <= LEEWAY
      return isReflected
        ? []
        : [
            `<${element.tagName.toLowerCase()} class="${element.getAttribute('class') ?? ''}"> is at ` +
              `${here.left}–${here.right}, not ${screen - there.right}–${screen - there.left}`,
          ]
    })
  })
}

/** What sticks out of the screen on either side, and is not inside something that scrolls. */
function overflowing(page: Page) {
  return page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement
    const found = scrollWidth > clientWidth ? [`the page is ${scrollWidth} wide`] : []
    for (const element of document.body.querySelectorAll('*')) {
      const { left, right, width } = element.getBoundingClientRect()
      if (width === 0 || (left >= -1 && right <= clientWidth + 1)) continue
      let clip = element.parentElement
      while (clip && getComputedStyle(clip).overflowX === 'visible') clip = clip.parentElement
      if (clip && clip !== document.body && clip !== document.documentElement) continue
      found.push(
        `<${element.tagName.toLowerCase()} class="${element.getAttribute('class') ?? ''}">`,
      )
    }
    return found
  })
}

/**
 * Controls whose middle belongs to something else once they are scrolled to, so a click
 * misses, and which a click reaches with the same page turned to read from left to right.
 */
function covered(page: Page) {
  return page.evaluate(() => {
    const controls = () => {
      const found = new Map<Element, string>()
      for (const control of document.body.querySelectorAll('a, button, input, select, textarea')) {
        // What is folded away has a box, and is not drawn.
        if (!control.checkVisibility({ visibilityProperty: true })) continue
        // `sr-only`, until it is focused.
        if (getComputedStyle(control).clipPath !== 'none') continue
        control.scrollIntoView({ block: 'center', inline: 'center' })
        const box = control.getClientRects()[0]!
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
        if (hit && (control.contains(hit) || hit.contains(control))) continue
        if (hit && hit.closest('label')?.contains(control)) continue
        found.set(
          control,
          `${control.outerHTML.slice(0, 160)} is under ${hit?.outerHTML.slice(0, 160)}`,
        )
      }
      window.scrollTo(0, 0)
      return found
    }
    const turned = [...document.querySelectorAll('[dir="rtl"]')]
    const mirrored = controls()
    for (const element of turned) element.setAttribute('dir', 'ltr')
    const plain = controls()
    for (const element of turned) element.setAttribute('dir', 'rtl')
    return [...mirrored].filter(([control]) => !plain.has(control)).map(([, problem]) => problem)
  })
}

for (const [account, path, widths] of SCREENS) {
  for (const size of widths) {
    test(`${path} is laid out from right to left — ${size.name}`, async () => {
      const page = await open(account, path, size)
      expect(await overflowing(page)).toEqual([])
      expect(await unmirrored(page)).toEqual([])
      expect(await covered(page)).toEqual([])
    })

    for (const theme of ['light', 'dark'] as const) {
      test(`${path} has no accessibility violations from right to left — ${size.name}, ${theme}`, async () => {
        const page = await open(account, path, size)
        if (theme === 'dark') {
          await page.evaluate(() => document.documentElement.classList.add('dark'))
        }
        const results = await new AxeBuilder({ page }).analyze()
        expect(results.violations).toEqual([])
      })
    }
  }
}

test('the rail is at the right, and its active tab reaches over the canvas beside it', async () => {
  const page = await open('learner', '/dashboard', DESKTOP)
  const rail = (await page.locator('aside').first().boundingBox())!
  const main = (await page.getByRole('main').boundingBox())!
  expect(rail.x + rail.width).toBe(DESKTOP.width)
  expect(main.x + main.width).toBe(rail.x)

  const tab = await page.locator('aside a[aria-current="page"]').evaluate((link) => {
    const { left, right } = getComputedStyle(link, '::before')
    return { left, right }
  })
  expect(tab).toEqual({ left: '-16px', right: '6px' })
  const canvas = page.locator('main > div')
  await expect(canvas).toHaveCSS('border-top-right-radius', '24px')
  await expect(canvas).toHaveCSS('border-top-left-radius', '0px')
})

test('an icon that points along the line is turned over, and no other is', async () => {
  const page = await open('learner', LESSON, DESKTOP)
  const turned = (name: string) =>
    page
      .getByRole('main')
      .locator(`svg.lucide-${name}`)
      .evaluateAll((icons) => [...new Set(icons.map((icon) => getComputedStyle(icon).scale))])
  expect(await turned('chevron-left')).toEqual(['-1 1'])
  expect(await turned('chevron-right')).toEqual(['-1 1'])
  expect(await turned('play')).toEqual(['none'])
  expect(await turned('clock')).toEqual(['none'])
})

test('a progress bar fills from the right', async () => {
  const page = await open('learner', '/dashboard', DESKTOP)
  const strip = page.getByRole('region', { name: accented('Continue learning') })
  const bar = (await strip.getByRole('progressbar').boundingBox())!
  const fill = (await strip.locator('[data-slot="progress-indicator"]').boundingBox())!
  // The end of the fill that is past the bar is cut off, so what shows starts at the other.
  expect(fill.x).toBeGreaterThan(bar.x)
  expect(fill.x).toBeLessThan(bar.x + bar.width)
  expect(fill.x + fill.width).toBeGreaterThan(bar.x + bar.width)
})

for (const [path, text] of [
  ['/grades', 'span[dir="auto"]'],
  [COURSE, 'b[dir="auto"]'],
] as const) {
  test(`a grade keeps its sign after its letter at ${path}`, async () => {
    const page = await open('learner', path, DESKTOP)
    const grade = page
      .getByRole('main')
      .locator(text)
      .filter({ hasText: /^\p{L}\+$/u })
    const [letter, sign] = await grade.evaluate((element) =>
      [0, 1].map((at) => {
        const range = document.createRange()
        range.setStart(element.firstChild!, at)
        range.setEnd(element.firstChild!, at + 1)
        return range.getBoundingClientRect().left
      }),
    )
    expect(sign).toBeGreaterThan(letter!)
  })
}

test('a recording still plays from left to right', async () => {
  const page = await open('learner', LESSON, DESKTOP)
  const rail = page.getByRole('slider', { name: accented('Video progress') })
  await expect(rail).toHaveCSS('direction', 'ltr')
})

test('the account menu opens under its button, and its items start at the right', async () => {
  const page = await open('learner', '/dashboard', DESKTOP)
  const button = page.getByRole('button', { name: accented('Account') })
  const { x } = (await button.boundingBox())!
  await button.click()
  const menu = page.getByRole('menu')
  await expect(menu).toHaveCSS('direction', 'rtl')
  expect((await menu.boundingBox())!.x).toBeCloseTo(x, 0)
  await page.keyboard.press('Escape')
})

test('a message appears at the left, all of it on the screen', async () => {
  const page = await open('learner', '/dashboard', DESKTOP)
  await page.getByRole('button', { name: accented('Quick add') }).click()
  const toast = page.locator('[data-sonner-toast]')
  await expect(toast).toBeVisible()
  const box = (await toast.boundingBox())!
  expect(box.x).toBeGreaterThan(0)
  expect(box.x + box.width).toBeLessThan(DESKTOP.width / 2)
})

test('the search panel has its close button at the left', async () => {
  const page = await open('learner', '/dashboard', MOBILE)
  await page.getByRole('button', { name: accented('Search'), exact: true }).click()
  const panel = page.getByRole('dialog')
  const close = (await panel.getByRole('button', { name: accented('Close') }).boundingBox())!
  expect(close.x + close.width).toBeLessThan(MOBILE.width / 2)
  await page.keyboard.press('Escape')
})
