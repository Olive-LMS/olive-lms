import { test, expect, type Page } from '@playwright/test'
import { PSEUDO_INSTALLATION } from '../playwright.config'
import { pseudoLocalize } from '../src/i18n/pseudo'
import { ACCOUNTS, PASSWORD, SIGNED_OUT, type Account } from './accounts'

/**
 * Every word of the shell and the learner's screens comes from the message
 * catalogue. On this server the catalogue is accented and the content is Greek,
 * so any plain letter left on a screen was written in the code.
 */

test.use({ baseURL: PSEUDO_INSTALLATION.url, storageState: SIGNED_OUT })

const COURSE = '/courses/crs_psy101'
const LESSONS = `${COURSE}/units/unit_psy101_6/lessons`
const ASSIGNMENTS = `${COURSE}/assignments`

/** What the English catalogue's `text` is called on this server. */
const accented = (text: string) => pseudoLocalize({ text }).text

/** Dates are in the language of the catalogue, unaccented. A receipt is an id, a link an address, a key a key. */
const NOT_FROM_THE_CATALOGUE = new RegExp(
  [
    '(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day',
    'Mon|Tue|Wed|Thu|Fri|Sat|Sun|Mo|Tu|We|Th|Fr|Sa|Su',
    'January|February|March|April|May|June|July|August|September|October|November|December',
    'Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec',
    'AM|PM|UTC',
  ]
    .map((words) => `\\b(${words})\\b`)
    .concat('\\d(st|nd|rd|th)\\b', '\\bsub_\\w+', 'https://example\\.com\\S*', 'alt\\+T$')
    .join('|'),
  'g',
)

/** Whatever is on the screen, or read out from it, that has a plain letter in it. */
async function english(page: Page, { outside = 'script, style, noscript' } = {}) {
  const words = await page.evaluate((outside) => {
    const SPOKEN = [
      'alt',
      'aria-description',
      'aria-label',
      'aria-roledescription',
      'aria-valuetext',
      'placeholder',
      'title',
    ]
    const found = [document.title]
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const { parentElement, textContent } = walker.currentNode
      if (!parentElement!.closest(outside)) found.push(textContent!)
    }
    for (const name of SPOKEN) {
      for (const element of document.body.querySelectorAll(`[${name}]`)) {
        if (!element.closest(outside)) found.push(element.getAttribute(name)!)
      }
    }
    return found
  }, outside)
  return [...new Set(words)].filter((text) =>
    /[a-z]/i.test(text.replace(NOT_FROM_THE_CATALOGUE, '')),
  )
}

/** A page that failed has few words on it, and would pass for a translated one. */
async function open(page: Page, path: string) {
  const response = await page.goto(path)
  expect(response!.status(), path).toBe(200)
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible()
  // What is folded away is not in the page, or not on the screen, until it is opened.
  await page.evaluate(() => {
    for (const details of document.querySelectorAll('details')) details.open = true
  })
  const folded = page.getByRole('main').locator('button[aria-expanded="false"]')
  while ((await folded.count()) > 0) await folded.first().click()
}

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

const SCREENS: readonly [Account, readonly string[]][] = [
  [
    'learner',
    [
      '/dashboard',
      '/courses',
      COURSE,
      `${LESSONS}/lsn_psy101_6_1`,
      `${LESSONS}/lsn_psy101_6_2`,
      `${LESSONS}/lsn_psy101_6_3`,
      `${ASSIGNMENTS}/gitm_psy101_final_1`,
      `${ASSIGNMENTS}/gitm_psy101_assignment_2`,
      '/planner',
      '/planner?view=week',
      '/grades',
      '/notifications',
      '/messages',
      '/profile',
      '/search',
      '/settings',
      '/support',
    ],
  ],
  // Teaches the course, so there is nothing to hand in.
  ['educator', [`${ASSIGNMENTS}/gitm_psy101_final_1`]],
  // Takes no course, so every screen is empty.
  [
    'admin',
    ['/dashboard', '/courses', '/grades', '/planner', '/planner?view=week', '/notifications'],
  ],
]

for (const [account, paths] of SCREENS) {
  for (const path of paths) {
    test(`${path} has no English on it for ${account}`, async () => {
      const page = pages.get(account)!
      await open(page, path)
      expect(await english(page)).toEqual([])
    })
  }
}

for (const [account, path] of [
  ['educator', '/teaching'],
  ['admin', '/admin'],
] as const) {
  test(`the shell around ${path} has no English on it`, async () => {
    const page = pages.get(account)!
    await open(page, path)
    expect(await english(page, { outside: 'script, style, noscript, main' })).toEqual([])
  })
}

test('what the shell opens has no English on it', async () => {
  const page = pages.get('admin')!
  await open(page, '/dashboard')
  await page.getByRole('button', { name: accented('Account') }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  expect(await english(page)).toEqual([])
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: accented('Quick add') }).click()
  await expect(page.locator('[data-sonner-toast]')).toBeVisible()
  expect(await english(page)).toEqual([])

  await page.setViewportSize({ width: 375, height: 812 })
  await page.getByRole('button', { name: accented('Search'), exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await english(page)).toEqual([])
})

test('what a lesson answers with has no English in it', async () => {
  const page = pages.get('learner')!
  await open(page, `${LESSONS}/lsn_psy101_6_2`)
  const asked: string[] = []
  page.on('dialog', (dialog) => {
    asked.push(dialog.message())
    return dialog.accept()
  })
  const toast = page.locator('[data-sonner-toast]')
  const body = `σημείωση ${Date.now()}`

  await page.getByLabel(accented('New note')).fill(body)
  await page.getByRole('button', { name: accented('Add note') }).click()
  await expect(toast.filter({ hasText: accented('Note added.') })).toBeVisible()
  const note = page.getByRole('listitem').filter({ hasText: body })
  expect(await english(page)).toEqual([])
  await note.getByRole('button', { name: accented('Delete note') }).click()
  await expect(toast.filter({ hasText: accented('Note deleted.') })).toBeVisible()
  expect(await english(page)).toEqual([])
  expect(asked).toEqual([accented('Delete this note? This can’t be undone.')])

  // A space passes the browser's own check, so it is the server that refuses it.
  await page.getByLabel(accented('New note')).fill(' ')
  await page.getByRole('button', { name: accented('Add note') }).click()
  await expect(page.getByText(accented('Write something first.'))).toBeVisible()
  expect(await english(page)).toEqual([])
})

test('what a hand-in answers with has no English in it', async () => {
  const page = pages.get('learner')!
  await open(page, `${ASSIGNMENTS}/gitm_psy101_final_1`)
  await page
    .locator('main form')
    .getByRole('button', { name: accented('Hand in') })
    .click()
  await expect(page.getByText(accented('Add your work first.'))).toBeVisible()
  await page
    .getByLabel(accented('Files'))
    .setInputFiles({ name: 'δοκίμιο', mimeType: 'text/plain', buffer: Buffer.from('δοκίμιο') })
  await expect(page.getByText(accented(' file ready.'))).toBeAttached()
  expect(await english(page)).toEqual([])
})

test('the document is in the institution’s language, and reads in its direction', async () => {
  const page = pages.get('learner')!
  await open(page, '/dashboard')
  await expect(page.locator('html')).toHaveAttribute('lang', PSEUDO_INSTALLATION.locale)
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
})

test('a page before sign-in is in English, and reads from left to right', async ({ page }) => {
  await page.goto('/sign-in')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
})
