import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { ACCOUNTS, PASSWORD, SIGNED_OUT, stateFor } from './accounts'

test.describe('signed out', () => {
  test.use({ storageState: SIGNED_OUT })

  for (const path of ['/', '/dashboard', '/teaching', '/admin']) {
    test(`${path} asks a visitor to sign in`, async ({ page }) => {
      await page.goto(path)
      await expect(page).toHaveURL(/\/sign-in$/)
    })
  }

  test('a wrong password is refused and the address is kept', async ({ page }) => {
    await page.goto('/sign-in')
    await page.getByLabel('Email').fill(ACCOUNTS.learner)
    await page.getByLabel('Password').fill('not-the-password')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'don’t match' })).toBeVisible()
    await expect(page.getByLabel('Email')).toHaveValue(ACCOUNTS.learner)
    await expect(page).toHaveURL(/\/sign-in$/)
  })

  test('signing in and out again', async ({ page }) => {
    await page.goto('/sign-in')
    await page.getByLabel('Email').fill(ACCOUNTS.learner)
    await page.getByLabel('Password').fill(PASSWORD)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/dashboard$/)

    await page.getByRole('button', { name: 'Account' }).click()
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/sign-in$/)
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/sign-in$/)
  })

  test('setup is closed once there are accounts', async ({ page }) => {
    await page.goto('/setup')
    await expect(page).toHaveURL(/\/sign-in$/)
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`the sign-in page has no accessibility violations — ${theme}`, async ({ page }) => {
      await page.goto('/sign-in')
      await page.addStyleTag({ content: '* { transition-duration: 0s !important }' })
      if (theme === 'dark') {
        await page.evaluate(() => document.documentElement.classList.add('dark'))
      }
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    })
  }
})

const ACCESS = [
  { account: 'learner', home: '/dashboard', refused: ['/teaching', '/admin', '/admin/people'] },
  { account: 'educator', home: '/teaching', refused: ['/admin', '/admin/people'] },
  { account: 'admin', home: '/admin', refused: [] },
] as const

for (const { account, home, refused } of ACCESS) {
  test.describe(`signed in as ${account}`, () => {
    test.use({ storageState: stateFor(account) })

    test(`lands on ${home}`, async ({ page }) => {
      await page.goto('/sign-in')
      await expect(page).toHaveURL(new RegExp(`${home}$`))
    })

    for (const path of refused) {
      test(`cannot open ${path}`, async ({ page }) => {
        const response = await page.goto(path)
        expect(response!.status()).toBe(404)
      })
    }
  })
}
