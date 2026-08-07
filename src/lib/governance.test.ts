import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8')

describe('repository governance', () => {
  it('is licensed AGPL-3.0', () => {
    const license = read('LICENSE')
    expect(license).toContain('GNU AFFERO GENERAL PUBLIC LICENSE')
    expect(license).toContain('Version 3')
  })

  it('credits both authors', () => {
    const authors = read('AUTHORS')
    expect(authors).toContain('Fouad Sader')
    expect(authors).toContain('Krunal Patel')
  })

  it('keeps local planning artifacts out of version control', () => {
    const ignored = read('.gitignore')
    for (const guard of ['.claude/', '*.plan.md', 'scratchpad/', '.superpowers/']) {
      expect(ignored).toContain(guard)
    }
  })

  it('requires review from a code owner', () => {
    expect(read('.github/CODEOWNERS')).toContain('@kpatel513')
  })
})
