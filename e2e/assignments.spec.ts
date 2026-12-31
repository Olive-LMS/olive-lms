import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type Download } from '@playwright/test'
import { ACCOUNTS, stateFor, type Account } from './accounts'

const FINAL = '/courses/crs_psy101/assignments/gitm_psy101_final_1'
const PROPOSAL = '/courses/crs_psy101/assignments/gitm_psy101_assignment_2'

const as = async (browser: Browser, account: Account) =>
  (await browser.newContext({ storageState: stateFor(account) })).newPage()

/** One green pixel. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==',
  'base64',
)

test('an assignment goes from its instructions to a mark, with a file', async ({ browser }) => {
  // Its own course, so nothing another test reads changes.
  const teacher = await as(browser, 'educator')
  const code = `A${Date.now().toString(36).toUpperCase()}`
  await teacher.goto('/teaching')
  await teacher.getByLabel('Course code').fill(code)
  await teacher.getByLabel('Course name').fill('Ecology')
  await teacher.getByRole('button', { name: 'Create course' }).click()
  await expect(teacher).toHaveURL(/\/teaching\/content\?course=/)
  const courseId = new URL(teacher.url()).searchParams.get('course')!
  await teacher.getByLabel('Unit title').first().fill('Ponds')
  await teacher.getByRole('button', { name: 'Add unit', exact: true }).click()
  await teacher.getByText('Add a lesson to unit “Ponds”').click()
  await teacher.getByLabel('Lesson title').first().fill('Life in a pond')
  await teacher.getByRole('button', { name: 'Add lesson' }).click()

  // A picture and a handout in the lesson.
  await teacher.getByRole('link', { name: 'Material for lesson “Life in a pond”' }).click()
  await teacher.getByText('Add a picture', { exact: true }).click()
  await teacher
    .getByLabel('Picture', { exact: true })
    .setInputFiles({ name: 'pond.png', mimeType: 'image/png', buffer: PNG })
  await expect(teacher.getByText('1 file ready.')).toBeAttached()
  await teacher.getByLabel('Description', { exact: true }).fill('A green pond')
  await teacher.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(teacher.getByRole('img', { name: 'A green pond' })).toBeVisible()
  await teacher.getByText('Add a file', { exact: true }).click()
  await teacher
    .getByLabel('File', { exact: true })
    .setInputFiles({ name: 'guide.txt', mimeType: 'text/plain', buffer: Buffer.from('Frogs') })
  // This form's own, because the picture's says the same until it empties.
  const handout = teacher.locator('form', { has: teacher.getByLabel('File', { exact: true }) })
  await expect(handout.getByText('1 file ready.')).toBeAttached()
  await handout.getByLabel('What it is').fill('Field guide')
  await handout.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(teacher.getByRole('link', { name: /Field guide/ })).toBeVisible()

  await teacher.goto(`/teaching/roster?course=${courseId}`)
  await teacher.getByLabel('Email addresses').fill(ACCOUNTS.classmate)
  await teacher.getByRole('button', { name: 'Enroll', exact: true }).click()
  await expect(teacher.getByRole('cell', { name: 'Carl Winkel', exact: true })).toBeVisible()

  await teacher.goto(`/teaching/grading?course=${courseId}`)
  await teacher.getByText('Add a category', { exact: true }).click()
  await teacher.getByLabel('Category name').fill('Essays')
  await teacher.getByLabel('Weight (%)').fill('100')
  await teacher.getByRole('button', { name: 'Add category' }).click()
  await teacher.getByText('Add an item', { exact: true }).click()
  await teacher.getByLabel('Item name').last().fill('Pond report')
  await teacher.getByLabel('Points').last().fill('20')
  await teacher.getByLabel('Due').last().fill('2026-05-22')
  await teacher.getByRole('button', { name: 'Add item' }).click()
  await teacher.getByRole('link', { name: 'Pond report' }).click()
  await teacher.getByText('Let students hand this in').click()
  await teacher.getByRole('textbox', { name: 'Instructions' }).click()
  await teacher.keyboard.type('Describe one pond.')
  await teacher.getByLabel('Attempts').fill('2')
  await teacher.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(teacher.getByText('Students hand this in on Olive.')).toBeVisible()
  const marking = teacher.url()
  await teacher.goto(`/teaching/content?course=${courseId}`)
  await teacher.getByRole('button', { name: 'Publish' }).click()
  await expect(teacher.getByText('Published', { exact: true })).toBeVisible()

  const student = await as(browser, 'classmate')
  await student.goto(`/courses/${courseId}`)
  await expect(student.getByRole('link', { name: /Pond report.*To do/ })).toBeVisible()
  await student.getByRole('link', { name: /Pond report/ }).click()
  await expect(student.getByText('Describe one pond.')).toBeVisible()
  await student.getByRole('textbox', { name: 'Your answer' }).click()
  await student.keyboard.type('It had newts.')
  await student.getByLabel('Files').setInputFiles([
    { name: 'pond notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Seven newts') },
    { name: 'photo.png', mimeType: 'image/png', buffer: PNG },
  ])
  await expect(student.getByText('2 files ready.')).toBeAttached()
  await student.getByRole('button', { name: 'Hand in', exact: true }).click()
  await expect(student.getByText(/Receipt sub_/)).toBeVisible()
  await expect(student.getByText('You have 1 attempt left.')).toBeVisible()
  // Ready for the second attempt, not still holding the first.
  await expect(student.getByRole('textbox', { name: 'Your answer' })).toHaveText('')
  const work = await student.getByRole('link', { name: /pond notes/ }).getAttribute('href')

  // A classmate of nobody here cannot read it by its address.
  const stranger = await as(browser, 'learner')
  expect((await stranger.request.get(work!)).status()).toBe(404)

  await teacher.goto(marking)
  await teacher.getByRole('link', { name: 'Open work from Carl Winkel' }).click()
  await expect(teacher.getByText('It had newts.')).toBeVisible()
  // The link opens a tab that closes itself once the download starts, and the
  // browser reports the download on whichever of the two it gets to first.
  const downloading = new Promise<Download>((resolve) => {
    teacher.on('download', resolve)
    teacher.on('popup', (popup) => popup.on('download', resolve))
  })
  await teacher.getByRole('link', { name: /pond notes/ }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('pond notes.txt')
  expect(await readFile(await download.path(), 'utf8')).toBe('Seven newts')
  await teacher.getByLabel('Mark for Carl Winkel').fill('18')
  await teacher.getByLabel('Feedback for Carl Winkel').fill('Good counting.')
  await teacher.getByRole('button', { name: 'Save marks' }).click()
  await expect(teacher.getByText('Saved 1 mark.')).toBeVisible()

  await student.reload()
  await expect(student.getByText('18 / 20')).toBeVisible()
  await expect(student.getByText('Good counting.')).toBeVisible()
})

test('a second tab cannot use up an attempt', async ({ browser }) => {
  const [first, second] = [await as(browser, 'classmate'), await as(browser, 'classmate')]
  for (const page of [first, second]) {
    await page.goto(FINAL)
    await page.getByRole('textbox', { name: 'Your answer' }).click()
    await page.keyboard.type('An answer')
  }
  await first.getByRole('button', { name: 'Hand in', exact: true }).click()
  await expect(first.getByText(/Receipt sub_/)).toBeVisible()
  await second.getByRole('button', { name: 'Hand in', exact: true }).click()
  await expect(second.getByText('You have already handed this in.', { exact: false })).toBeVisible()
  // What was typed is still there to copy.
  await expect(second.getByRole('textbox', { name: 'Your answer' })).toHaveText('An answer')
})

const SCREENS: [string, string, Account][] = [
  ['an assignment to do', FINAL, 'learner'],
  ['a marked assignment', PROPOSAL, 'learner'],
  ['the course page', '/courses/crs_psy101', 'learner'],
  ['marking', '/teaching/grading?course=crs_psy101&item=gitm_psy101_assignment_2', 'educator'],
  [
    'one student’s work',
    '/teaching/grading/gitm_psy101_assignment_2/usr_donna?course=crs_psy101',
    'educator',
  ],
]
for (const [name, url, account] of SCREENS) {
  for (const [width, theme] of [
    [1280, 'light'],
    [1280, 'dark'],
    [375, 'light'],
  ] as const) {
    test(`${name} is accessible and fits, ${theme} at ${width}`, async ({ browser }) => {
      const context = await browser.newContext({
        storageState: stateFor(account),
        viewport: { width, height: 900 },
        colorScheme: theme,
      })
      const page = await context.newPage()
      await page.goto(url)
      await page.evaluate(
        (t) => document.documentElement.classList.toggle('dark', t === 'dark'),
        theme,
      )
      // Everything folded away is checked too.
      await page
        .locator('details')
        .evaluateAll((all) => all.forEach((d) => d.setAttribute('open', '')))
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations).toEqual([])
      const wide = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(wide).toBeLessThanOrEqual(width)
    })
  }
}
