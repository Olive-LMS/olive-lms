import { readdirSync } from 'node:fs'
import { createTranslator } from 'next-intl'
import { describe, expect, it } from 'vitest'
import { say } from '@/test/messages'
import { catalogueFor, type Messages } from './catalogue'
import en from './messages/en'

describe('the English catalogue', () => {
  it('has every file in its folder', () => {
    const files = readdirSync('src/i18n/messages/en').filter((file) => file.endsWith('.json'))
    expect(files.length).toBeGreaterThan(0)
    expect(Object.keys(en).sort()).toEqual(files.map((file) => file.replace('.json', '')).sort())
  })

  it('stops a test, and the type check, at a key it does not have', () => {
    // @ts-expect-error no such message
    expect(() => say('common.nothing')).toThrow(/MISSING_MESSAGE/)
  })

  const messagesIn = (value: object, prefix: string): [string, string][] =>
    Object.entries(value).flatMap(([key, inner]) =>
      typeof inner === 'string'
        ? [[`${prefix}${key}`, inner] as [string, string]]
        : messagesIn(inner, `${prefix}${key}.`),
    )

  it.each(messagesIn(en, ''))('%s can be read', (_key, message) => {
    // Nothing is filled in, so that is the one complaint a sound message draws.
    const complaints: string[] = []
    createTranslator({
      locale: 'en',
      messages: { message },
      onError: (error) => complaints.push(error.message),
    })('message')
    for (const complaint of complaints) expect(complaint).toMatch(/^FORMATTING_ERROR/)
  })
})

describe('the catalogue for an institution', () => {
  it('is its language’s, for every region that speaks it', () => {
    for (const locale of ['en', 'en-GB', 'en-AE']) {
      expect(catalogueFor(locale)).toEqual({ locale, messages: en })
    }
  })

  it('is English where its own language has none, plurals and numbers too', () => {
    expect(catalogueFor('ar-EG')).toEqual({ locale: 'en', messages: en })
    expect(catalogueFor('de-CH')).toEqual({ locale: 'en', messages: en })
  })

  it('is accented for either pseudo-locale', () => {
    for (const pseudo of ['en-XA', 'ar-XB']) {
      const { locale, messages } = catalogueFor(pseudo)
      const t = createTranslator<Messages>({ locale, messages })
      expect(t('common.close')).toBe('Çļöšé')
    }
  })
})
