import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { ACCOUNTS, stateFor } from './accounts'

test.describe('a lesson', () => {
  test.use({ storageState: stateFor('educator') })

  test('is written by an educator and worked through by a student', async ({ page, browser }) => {
    page.on('dialog', (dialog) =>
      dialog.accept(dialog.type() === 'prompt' ? 'example.com/reading' : undefined),
    )

    // A course to write it in.
    await page.goto('/teaching')
    await page.getByLabel('Course code').fill(`L${Date.now().toString(36).toUpperCase()}`)
    await page.getByLabel('Course name').fill('Ecology')
    await page.getByRole('button', { name: 'Create course' }).click()
    await expect(page).toHaveURL(/\/teaching\/content\?course=/)
    const courseId = new URL(page.url()).searchParams.get('course')!
    await page.getByLabel('Unit title').fill('Ponds')
    await page.getByRole('button', { name: 'Add unit', exact: true }).click()
    await page.getByText('Add a lesson to unit “Ponds”').click()
    for (const title of ['Life in a pond', 'Seasons']) {
      await page.getByLabel('Lesson title').last().fill(title)
      await page.getByRole('button', { name: 'Add lesson' }).click()
      await expect(page.getByText(title, { exact: false }).first()).toBeVisible()
    }
    await page.getByRole('link', { name: 'Material for lesson “Life in a pond”' }).click()
    await expect(page.getByText('Nothing in this lesson yet.')).toBeVisible()

    // Text, with formatting and a link.
    await page.getByText('Add text', { exact: true }).click()
    const editor = page.getByRole('textbox', { name: 'Text' })
    await editor.click()
    await page.getByRole('button', { name: 'Heading', exact: true }).click()
    await page.keyboard.type('What lives here')
    await page.keyboard.press('Enter')
    await page.keyboard.type('Read more')
    await page.keyboard.press('Shift+Home')
    await page.getByRole('button', { name: 'Link', exact: true }).click()
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'What lives here' })).toBeVisible()
    // Ready for the next one, not still holding the last.
    await expect(editor.last()).toHaveText('')

    // A video, with a transcript.
    await page.getByText('Add a video', { exact: true }).click()
    await page.getByLabel('Video link').last().fill('/demo/introduction-to-psychology.webm')
    await page.getByRole('button', { name: 'Add', exact: true }).last().click()
    await expect(page.getByRole('region', { name: 'Life in a pond' })).toBeVisible()
    await expect(page.getByText('Add a video', { exact: true })).toHaveCount(0)
    await page.getByText('Transcript', { exact: true }).first().click()
    await page.getByLabel('Transcript').fill('0:10 Here is a frog.\n20:00 And here is a newt.')
    await page.getByRole('button', { name: 'Save transcript' }).click()
    await expect(page.getByText('Transcript saved.')).toBeVisible()
    const lessonId = new URL(page.url()).pathname.split('/').at(-1)!

    await page.goto(`/teaching/roster?course=${courseId}`)
    await page.getByLabel('Email addresses').fill(ACCOUNTS.classmate)
    await page.getByRole('button', { name: 'Enroll', exact: true }).click()
    await expect(page.getByRole('cell', { name: 'Carl Winkel', exact: true })).toBeVisible()
    await page.goto(`/teaching/content?course=${courseId}`)
    await page.getByRole('button', { name: 'Publish' }).click()
    await expect(page.getByText('Published', { exact: true })).toBeVisible()

    // The student's turn.
    const context = await browser.newContext({ storageState: stateFor('classmate') })
    const student = await context.newPage()
    student.on('dialog', (dialog) => dialog.accept())
    await student.goto(`/courses/${courseId}`)
    await student.getByRole('link', { name: 'Start' }).click()
    await expect(student).toHaveURL(new RegExp(`/lessons/${lessonId}$`))
    await expect(student.getByRole('heading', { name: 'What lives here' })).toBeVisible()
    await expect(student.getByRole('link', { name: 'Read more' })).toHaveAttribute(
      'href',
      'https://example.com/reading',
    )

    // It plays, from the line in the transcript that was chosen.
    const slider = student.getByRole('slider', { name: 'Video progress' })
    await student.getByRole('button', { name: 'Play from 20:00' }).click()
    await student.getByRole('button', { name: 'Play', exact: true }).click()
    await expect
      .poll(async () => Number(await slider.getAttribute('aria-valuenow')))
      .toBeGreaterThan(1201)
    await student.getByRole('button', { name: 'Captions' }).click()
    const caption = () =>
      student
        .locator('video')
        .evaluate((video: HTMLVideoElement) =>
          [...(video.textTracks[0]?.activeCues ?? [])].map((cue) => (cue as VTTCue).text),
        )
    await expect.poll(caption).toEqual(['And here is a newt.'])

    const saved = student.waitForResponse((response) => response.request().method() === 'POST')
    await student.getByRole('button', { name: 'Pause' }).click()
    await saved
    await student.getByLabel('New note').fill('Newts are not frogs.')
    await student.getByRole('button', { name: 'Add note' }).click()
    await expect(student.getByRole('button', { name: /^Play from 20:0/ })).toHaveCount(2)
    await student.getByRole('button', { name: 'Mark complete' }).click()
    await expect(student.getByText('Completed', { exact: true })).toBeVisible()

    // All of it is still there next time.
    await student.reload()
    await expect(student.getByText('Newts are not frogs.').first()).toBeVisible()
    await expect(student.getByText('Completed', { exact: true })).toBeVisible()
    expect(Number(await slider.getAttribute('aria-valuenow'))).toBeGreaterThan(1200)
    await student.getByRole('link', { name: 'Next lesson' }).click()
    await expect(student.getByRole('heading', { level: 1, name: 'Seasons' })).toBeVisible()
    await expect(student.getByText('There’s nothing in this lesson yet.')).toBeVisible()
    await student.goto(`/courses/${courseId}`)
    await expect(student.getByText('50%').first()).toBeVisible()

    await page.getByRole('button', { name: 'Return to draft' }).click()
    await expect(page.getByText('Draft', { exact: true })).toBeVisible()
    await context.close()
  })

  for (const width of [1280, 375]) {
    for (const theme of ['light', 'dark'] as const) {
      test(`can be edited accessibly — ${width}px, ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto('/teaching/content/lsn_psy101_6_2?course=crs_psy101')
        await page.addStyleTag({ content: '* { transition-duration: 0s !important }' })
        await page.evaluate((dark) => {
          document.documentElement.classList.toggle('dark', dark)
          for (const details of document.querySelectorAll('details')) details.open = true
        }, theme === 'dark')
        await expect(page.getByRole('textbox', { name: 'Text' }).first()).toBeVisible()
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
        const overflows = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        )
        expect(overflows).toBe(false)
      })
    }
  }

  test('fits a phone however many lessons its unit has', async ({ browser }) => {
    const context = await browser.newContext({
      storageState: stateFor('learner'),
      viewport: { width: 375, height: 900 },
    })
    const student = await context.newPage()
    await student.goto('/courses/crs_psy101/units/unit_psy101_6/lessons/lsn_psy101_6_2')
    const track = student.getByRole('listitem', { name: /, current$/ }).locator('..')
    const overflows = () =>
      student.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      )
    await expect(track).toBeVisible()
    expect(await overflows()).toBe(false)
    await track.evaluate((list) => {
      const steps = [...list.children]
      for (let i = 0; i < 5; i++) list.append(...steps.map((step) => step.cloneNode(true)))
    })
    expect(await overflows()).toBe(false)
    await context.close()
  })

  test('of somebody else’s course cannot be opened for editing', async ({ page }) => {
    for (const course of ['crs_mat201', 'crs_psy101']) {
      const response = await page.goto(`/teaching/content/lsn_mat201_1_1?course=${course}`)
      expect(response!.status()).toBe(404)
    }
  })
})
