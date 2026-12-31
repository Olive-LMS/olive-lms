import { describe, expect, it } from 'vitest'
import { initialsOf, slugify } from './names'

describe('initialsOf', () => {
  it.each([
    ['Donna Leblanc', 'DL'],
    ['  ana  maria de souza ', 'AS'],
    ['Plato', 'P'],
    ['Élodie Ünal', 'ÉÜ'],
    ['李 小龙', '李小'],
  ])('%s → %s', (name, initials) => {
    expect(initialsOf(name)).toBe(initials)
  })
})

describe('slugify', () => {
  it.each([
    ['École Zürich', 'ecole-zurich'],
    ['  St. John’s College!', 'st-john-s-college'],
    ['東京大学', ''],
    // `demo:olive` is the slug the demo loader deletes by.
    ['demo:olive', 'demo-olive'],
  ])('%s → %s', (name, slug) => {
    expect(slugify(name)).toBe(slug)
  })
})
