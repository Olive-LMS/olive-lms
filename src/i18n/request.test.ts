import { createTranslator } from 'next-intl'
import { expect, it, vi } from 'vitest'
import requestConfig from './request'

const theirs = vi.hoisted(() => ({ locale: 'en-GB', timeZone: 'Asia/Dubai' }))
vi.mock('next-intl/server', () => ({ getRequestConfig: (config: unknown) => config }))
vi.mock('./institution', () => ({ currentInstitution: async () => theirs }))

it('writes dates by the institution’s calendar and clock', async () => {
  const config = await requestConfig({ requestLocale: Promise.resolve(undefined) })
  const t = createTranslator(config as Parameters<typeof createTranslator>[0])
  const date = new Date('2026-03-05T19:59:00.000Z')
  expect(t('course.due' as never, { date } as never)).toBe('Due Thu 5 Mar, 23:59 GST')
})
