import { test, expect } from '@playwright/test'
import { ACCOUNTS, PASSWORD, stateFor, type Account } from './accounts'

for (const account of Object.keys(ACCOUNTS) as Account[]) {
  test(`sign in as ${account}`, async ({ page }) => {
    await page.goto('/sign-in')
    await page.getByLabel('Email').fill(ACCOUNTS[account])
    await page.getByLabel('Password').fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('button', { name: 'Account' })).toBeVisible()
    await page.context().storageState({ path: stateFor(account) })
  })
}
