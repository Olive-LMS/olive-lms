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
