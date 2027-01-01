import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import postgres from 'postgres'
import { SIGNED_OUT } from './accounts'
import { EMPTY_INSTALLATION } from '../playwright.config'

/** An installation nobody has claimed, on a server and database of its own. */
const db = postgres(EMPTY_INSTALLATION.databaseUrl, { max: 1, onnotice: () => {} })

test.use({ baseURL: EMPTY_INSTALLATION.url, storageState: SIGNED_OUT })
test.beforeEach(async () => {
  await db`truncate organizations cascade`
})
test.afterAll(() => db.end())

test('an institution is set up by keyboard alone, once its time zone is one that exists', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/setup$/)

  await page.getByLabel('Setup token').focus()
  const type = async (label: string, text: string) => {
    await expect(page.getByLabel(label)).toBeFocused()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type(text)
    // Puts the browser's suggestions away, which would otherwise take the next key.
    await page.keyboard.press('Escape')
  }
  const fillIn = async (zone: string) => {
    await type('Setup token', EMPTY_INSTALLATION.setupToken)
    await page.keyboard.press('Tab')
    await type('Institution', 'École Zürich')
    await page.keyboard.press('Tab')
    await type('Time zone', zone)
    await page.keyboard.press('Tab')
    await type('Language and region', 'de-ch')
    await page.keyboard.press('Tab')
    await type('Your name', 'Ada Lovelace')
    await page.keyboard.press('Tab')
    await type('Email', 'ada@olive.test')
    await page.keyboard.press('Tab')
    await type('Password', 'correct-horse-battery')
    await page.keyboard.press('Enter')
  }

  await fillIn('Europe/Zurick')
  await expect(page.getByRole('alert').filter({ hasText: 'time zone' })).toBeVisible()
  await expect(page.getByLabel('Time zone')).toHaveValue('Europe/Zurick')
  await expect(page.getByLabel('Institution')).toHaveValue('École Zürich')
  expect(await db`select 1 from organizations`).toHaveLength(0)

  await page.getByLabel('Setup token').focus()
  await fillIn('Europe/Zurich')
  // Hashing the password and signing in come first, which takes longer than a page does.
  await page.waitForURL(/\/admin$/)
  expect([...(await db`select time_zone, locale from organizations`)]).toEqual([
    { time_zone: 'Europe/Zurich', locale: 'de-CH' },
  ])
  await expect(page.locator('html')).toHaveAttribute('lang', 'de-CH')
})

test('a day typed into a form is that day where the institution is', async ({ page }) => {
  // The server and this browser are both in Los Angeles, twelve hours behind.
  await page.goto('/setup')
  await page.getByLabel('Setup token').fill(EMPTY_INSTALLATION.setupToken)
  await page.getByLabel('Institution').fill('Dune College')
  await page.getByLabel('Time zone').fill('Asia/Dubai')
  await page.getByLabel('Language and region').fill('en-GB')
  await page.getByLabel('Your name').fill('Ada Lovelace')
  await page.getByLabel('Email').fill('ada@olive.test')
  await page.getByLabel('Password').fill('correct-horse-battery')
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/admin$/)

  await page.goto('/admin/catalog')
  await page.getByLabel('Term name').fill('Spring')
  await page.getByLabel('First day').fill('2026-01-05')
  await page.getByLabel('Last day').fill('2026-06-26')
  await page.getByRole('button', { name: 'Add term' }).click()
  await expect(page.getByText('Added Spring.')).toBeVisible()

  await page.goto('/teaching')
  await page.getByLabel('Course code').fill('BOT1')
  await page.getByLabel('Course name').fill('Botany')
  await page.getByRole('button', { name: 'Create course' }).click()
  await expect(page).toHaveURL(/\/teaching\/content\?course=/)
  await page.getByLabel('Unit title').fill('Leaves')
  await page.getByLabel('Opens', { exact: true }).selectOption('onDate')
  await page.getByLabel('Date (if it opens on one)').fill('2026-03-01')
  await expect(page.getByText('Opens at midnight, Asia/Dubai time.')).toBeVisible()
  await page.getByRole('button', { name: 'Add unit', exact: true }).click()
  await expect(page.getByText('Opens 2026-03-01')).toBeVisible()

  await page.goto(page.url().replace('content', 'grading'))
  await page.getByText('Add a category', { exact: true }).click()
  await page.getByLabel('Category name').fill('Essays')
  await page.getByLabel('Weight (%)').fill('100')
  await page.getByRole('button', { name: 'Add category' }).click()
  await expect(page.getByRole('heading', { name: 'Essays · 100%' })).toBeVisible()
  await page.getByText('Add an item', { exact: true }).click()
  await page.getByLabel('Item name').last().fill('Petals')
  await page.getByLabel('Due').last().fill('2026-03-05')
  await page.getByRole('button', { name: 'Add item' }).click()
  await expect(page.getByText('due 2026-03-05')).toBeVisible()

  const [stored] = await db`select due_at, release_at from grade_items, units`
  expect(stored!.due_at.toISOString()).toBe('2026-03-05T19:59:00.000Z')
  expect(stored!.release_at.toISOString()).toBe('2026-02-28T20:00:00.000Z')
})

test('the time zone field suggests zones', async ({ page }) => {
  await page.goto('/setup')
  const suggestions = page.locator('datalist option')
  await expect(suggestions.first()).toHaveAttribute('value', 'UTC')
  await expect(page.locator('datalist option[value="Asia/Dubai"]')).toHaveCount(1)
  const list = await page.getByLabel('Time zone').getAttribute('list')
  await expect(page.locator('datalist')).toHaveAttribute('id', list!)
})

for (const theme of ['light', 'dark'] as const) {
  test(`the setup page has no accessibility violations — ${theme}`, async ({ page }) => {
    await page.goto('/setup')
    await page.addStyleTag({ content: '* { transition-duration: 0s !important }' })
    if (theme === 'dark') {
      await page.evaluate(() => document.documentElement.classList.add('dark'))
    }
    await expect(page.getByLabel('Time zone')).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  })
}
