import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { stateFor } from './accounts'

const signedInAs = async (browser: import('@playwright/test').Browser, who: 'learner') =>
  (await browser.newContext({ storageState: stateFor(who) })).newPage()

test.describe('teaching', () => {
  test.use({ storageState: stateFor('educator') })

  test('a course goes from nothing to a student’s gradebook', async ({ page, browser }) => {
    // Unique per run, because a server kept between runs keeps its database.
    const code = `T${Date.now().toString(36).toUpperCase()}`
    page.on('dialog', (dialog) => dialog.accept())

    await page.goto('/teaching')
    await page.getByLabel('Course code').fill(code)
    await page.getByLabel('Course name').fill('Botany')
    await page.getByRole('button', { name: 'Create course' }).click()
    await expect(page).toHaveURL(/\/teaching\/content\?course=/)
    await expect(page.getByText('Draft', { exact: true })).toBeVisible()
    const courseId = new URL(page.url()).searchParams.get('course')!

    const addUnit = page.locator('form', {
      has: page.getByRole('button', { name: 'Add unit', exact: true }),
    })
    for (const title of ['Leaves', 'Roots']) {
      await addUnit.getByLabel('Unit title').fill(title)
      await addUnit.getByRole('button').click()
      await expect(page.getByRole('heading', { name: title })).toBeVisible()
    }
    await page.getByRole('button', { name: 'Move unit “Roots” up' }).click()
    await expect(page.getByRole('heading', { name: 'Unit 1: Roots' })).toBeVisible()

    await page.getByText('Add a lesson to unit “Roots”').click()
    const roots = page.getByRole('listitem').filter({ hasText: 'Unit 1: Roots' })
    await roots.getByLabel('Lesson title').first().fill('What roots do')
    await roots.getByRole('button', { name: 'Add lesson' }).click()
    await expect(page.getByText('1. What roots do')).toBeVisible()

    await page.goto(`/teaching/roster?course=${courseId}`)
    await page.getByLabel('Email addresses').fill('donna.l@olivelx.edu')
    await page.getByRole('button', { name: 'Enroll', exact: true }).click()
    await expect(page.getByRole('cell', { name: 'Donna Leblanc', exact: true })).toBeVisible()

    await page.goto(`/teaching/grading?course=${courseId}`)
    await page.getByText('Add a category', { exact: true }).click()
    await page.getByLabel('Category name').fill('Exams')
    await page.getByLabel('Weight (%)').fill('100')
    await page.getByRole('button', { name: 'Add category' }).click()
    await expect(page.getByRole('heading', { name: 'Exams · 100%' })).toBeVisible()
    await page.getByText('Add an item', { exact: true }).click()
    await page.getByLabel('Item name').last().fill('Final')
    await page.getByLabel('Points').last().fill('50')
    await page.getByLabel('Due').last().fill('2026-06-01')
    await page.getByRole('button', { name: 'Add item' }).click()
    await page.getByRole('link', { name: 'Final' }).click()
    await page.getByLabel('Mark for Donna Leblanc').fill('47')
    await page.getByRole('button', { name: 'Save marks' }).click()
    // Leaving sooner can show the marks as they were before the save.
    await expect(page.getByText('Saved 1 mark.')).toBeVisible()
    await page.getByRole('link', { name: 'Back to all marks' }).click()
    await expect(page.getByRole('cell', { name: 'A · 94%' })).toBeVisible()

    const student = await signedInAs(browser, 'learner')
    expect((await student.goto(`/courses/${courseId}`))!.status()).toBe(404)
    await page.goto(`/teaching/content?course=${courseId}`)
    await page.getByRole('button', { name: 'Publish' }).click()
    await expect(page.getByText('Published', { exact: true })).toBeVisible()
    await student.goto(`/courses/${courseId}`)
    await expect(student.getByRole('heading', { name: 'Botany' })).toBeVisible()
    await student.goto(`/grades?course=${courseId}`)
    await expect(student.getByText('A', { exact: true }).first()).toBeVisible()

    // Out of the way of the tests that read the learner's screens.
    await page.getByRole('button', { name: 'Return to draft' }).click()
    await expect(page.getByText('Draft', { exact: true })).toBeVisible()
    await student.context().close()
  })

  test('units added at the same moment take different places', async ({ page, context }) => {
    // Here and not in a unit test: it takes a database serving several
    // connections at once for two edits to be able to overlap.
    await page.goto('/teaching')
    await page.getByLabel('Course code').fill(`S${Date.now().toString(36).toUpperCase()}`)
    await page.getByLabel('Course name').fill('Shared')
    await page.getByRole('button', { name: 'Create course' }).click()
    await expect(page).toHaveURL(/\/teaching\/content\?course=/)

    const titles = ['A', 'B', 'C', 'D', 'E', 'F']
    const tabs = await Promise.all(
      titles.map(async (title) => {
        const tab = await context.newPage()
        await tab.goto(page.url())
        await tab.getByLabel('Unit title').fill(title)
        return tab
      }),
    )
    await Promise.all(
      tabs.map(async (tab) => {
        await tab.getByRole('button', { name: 'Add unit', exact: true }).click()
        await expect(tab.getByText(/^Added “/)).toBeVisible()
      }),
    )
    await page.reload()
    const headings = await page.getByRole('heading', { name: /^Unit \d+: / }).allTextContents()
    expect(headings.map((h) => h.split(':')[0])).toEqual(titles.map((_, i) => `Unit ${i + 1}`))
  })

  test('a course somebody else teaches is not there', async ({ page }) => {
    const response = await page.goto('/teaching/content?course=crs_mat201')
    expect(response!.status()).toBe(404)
  })
})

async function scan(page: Page, theme: 'light' | 'dark') {
  await page.addStyleTag({ content: '* { transition-duration: 0s !important }' })
  if (theme === 'dark') await page.evaluate(() => document.documentElement.classList.add('dark'))
  // Every folded form open, so it is read too.
  await page.evaluate(() => {
    for (const details of document.querySelectorAll('details')) details.open = true
  })
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  const overflows = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
  expect(overflows).toBe(false)
}

const SCREENS = [
  { path: '/teaching', account: 'educator' },
  { path: '/teaching/content?course=crs_psy101', account: 'educator' },
  { path: '/teaching/roster?course=crs_psy101', account: 'educator' },
  { path: '/teaching/grading?course=crs_psy101', account: 'educator' },
  {
    path: '/teaching/grading?course=crs_psy101&item=gitm_psy101_quiz_1',
    account: 'educator',
  },
  { path: '/admin/catalog', account: 'admin' },
] as const

for (const { path, account } of SCREENS) {
  test.describe(path, () => {
    test.use({ storageState: stateFor(account) })
    for (const width of [1280, 375]) {
      for (const theme of ['light', 'dark'] as const) {
        test(`is accessible and fits — ${width}px, ${theme}`, async ({ page }) => {
          await page.setViewportSize({ width, height: 900 })
          await page.goto(path)
          await scan(page, theme)
        })
      }
    }
  })
}
