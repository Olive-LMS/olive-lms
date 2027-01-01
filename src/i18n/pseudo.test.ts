import { createTranslator } from 'next-intl'
import { describe, expect, it } from 'vitest'
import messages from './messages/en'
import { pseudoLocalize } from './pseudo'

const translate = (message: string, values = {}) =>
  createTranslator({ locale: 'en', messages: pseudoLocalize({ message }) })('message', values)

describe('a pseudo-locale', () => {
  it('accents every letter and keeps the rest', () => {
    expect(translate('Save note: 5 — “x”…')).toBe('Šåṽé ñöţé: 5 — “ẋ”…')
  })

  it('leaves what is filled in as it was', () => {
    expect(translate('Open {name}', { name: 'Psychology' })).toBe('Öþéñ Psychology')
  })

  it('accents every form of a plural or a choice, and still picks one', () => {
    const message = '{count, plural, one {# day} other {# days}}'
    expect(translate(message, { count: 1 })).toBe('1 ðåý')
    expect(translate(message, { count: 2000 })).toBe('2,000 ðåýš')
    expect(translate('{kind, select, a {Lab} other {Exam}}', { kind: 'a' })).toBe('Ļåƀ')
  })

  it('accents what is inside a tag, and not its name', () => {
    expect(pseudoLocalize({ message: 'Grade <b>{letter} or so</b>' })).toEqual({
      message: 'Ĝŕåðé <b>{letter} öŕ šö</b>',
    })
  })

  it('has every key of the catalogue it is made from', () => {
    const keys = (value: object): string[] =>
      Object.entries(value).flatMap(([key, inner]) =>
        typeof inner === 'string' ? [key] : keys(inner).map((rest) => `${key}.${rest}`),
      )
    expect(keys(pseudoLocalize(messages))).toEqual(keys(messages))
  })
})
