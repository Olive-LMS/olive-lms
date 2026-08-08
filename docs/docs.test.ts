import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8')

/** Split the notes file into its `## Subject` entries. */
function entries(path: string): Array<{ title: string; body: string }> {
  return read(path)
    .split(/^## /m)
    .slice(1)
    .map((chunk) => ({ title: chunk.split('\n')[0].trim(), body: chunk }))
}

const REQUIRED_FIELDS = [
  '**Audience:**',
  '**Public surface:**',
  '**What a reader must understand:**',
  '**Why it is this way:**',
  '**Wiki page this feeds:**',
] as const

const noteFiles = readdirSync(resolve(process.cwd(), 'docs/notes')).filter((f) =>
  f.endsWith('.md'),
)

describe.each(noteFiles)('engineering notes — %s', (file) => {
  const notes = entries(`docs/notes/${file}`)

  it('has at least one entry', () => {
    expect(notes.length).toBeGreaterThan(0)
  })

  it('gives every entry the full field set, including its rationale', () => {
    for (const { title, body } of notes) {
      for (const field of REQUIRED_FIELDS) {
        expect(body, `"${title}" is missing ${field}`).toContain(field)
      }
    }
  })

  it('titles entries by subject, never by internal task number', () => {
    for (const { title } of notes) {
      expect(title, `"${title}" leaks the internal build process`).not.toMatch(
        /^(task|step|phase)\s*\d/i,
      )
    }
  })

  it('points every entry at a wiki page that exists', () => {
    const pages = new Set(
      readdirSync(resolve(process.cwd(), 'docs/wiki')).filter((f) => f.endsWith('.md')),
    )
    for (const { title, body } of notes) {
      const value = body.split('**Wiki page this feeds:**')[1]?.split('\n')[0]?.trim() ?? ''
      const target = value.split(/\s+/)[0]
      if (target === 'none') continue
      expect(pages, `"${title}" points at ${target}, which is not in docs/wiki/`).toContain(target)
    }
  })
})

describe('engineering notes', () => {
  const notes = entries('docs/notes/foundation.md')

  it('covers every area of the foundation', () => {
    const covered = notes.map((e) => e.title.toLowerCase()).join(' | ')
    for (const area of [
      'scaffold',
      'governance',
      'environment',
      'design tokens',
      'primitives',
      'icon',
      'illustration',
      'adapter',
      'database',
      'design system route',
      'documentation',
    ]) {
      expect(covered, `no notes entry covers "${area}"`).toContain(area)
    }
  })

  it('gives every entry the full field set, including its rationale', () => {
    for (const { title, body } of notes) {
      for (const field of REQUIRED_FIELDS) {
        expect(body, `"${title}" is missing ${field}`).toContain(field)
      }
    }
  })

  it('titles entries by subject, never by internal task number', () => {
    for (const { title } of notes) {
      expect(title, `"${title}" leaks the internal build process`).not.toMatch(
        /^(task|step|phase)\s*\d/i,
      )
    }
  })

  it('points every entry at a wiki page that exists', () => {
    // Nine of the ten pointers once named pages nobody had written
    // (Contributing.md, Theming.md, Components.md, …). A pointer to a
    // missing page is worse than none: it reads as "the public docs cover
    // this" when they do not. `none` stays legal — some entries have no
    // public counterpart — but a name has to resolve.
    const pages = new Set(
      readdirSync(resolve(process.cwd(), 'docs/wiki')).filter((f) => f.endsWith('.md')),
    )
    for (const { title, body } of notes) {
      const value = body.split('**Wiki page this feeds:**')[1]?.split('\n')[0]?.trim() ?? ''
      const target = value.split(/\s+/)[0]
      if (target === 'none') continue
      expect(pages, `"${title}" points at ${target}, which is not in docs/wiki/`).toContain(target)
    }
  })

  it('records an ADR for each foundational architectural decision', () => {
    const adrs = readdirSync(resolve(process.cwd(), 'docs/adr'))
    expect(adrs.length).toBeGreaterThanOrEqual(4)
    for (const file of adrs) {
      const adr = read(`docs/adr/${file}`)
      expect(adr, `${file} lacks a Decision section`).toContain('## Decision')
      expect(adr, `${file} lacks a Consequences section`).toContain('## Consequences')
    }
  })

  it('links every wiki page from the sidebar', () => {
    const sidebar = read('docs/wiki/_Sidebar.md')
    const pages = readdirSync(resolve(process.cwd(), 'docs/wiki')).filter(
      (f) => f.endsWith('.md') && !f.startsWith('_'),
    )
    for (const page of pages) {
      const name = page.replace(/\.md$/, '')
      expect(sidebar, `${name} is not linked from _Sidebar.md`).toContain(name)
    }
  })

  it('uses hyphenated wiki filenames, as GitHub wikis require', () => {
    const pages = readdirSync(resolve(process.cwd(), 'docs/wiki'))
    for (const page of pages) {
      expect(page, `"${page}" contains a space`).not.toMatch(/\s/)
    }
  })

  it('covers every area of the shell', () => {
    const covered = entries('docs/notes/shell.md')
      .map((e) => e.title.toLowerCase())
      .join(' | ')
    for (const area of [
      'ink tiers',
      'form controls',
      'avatars',
      'tabs',
      'progress',
      'table',
      'sheet',
      'navigation config',
      'rail',
      'header',
      'shell',
      'responsive',
    ]) {
      expect(covered, `no notes entry covers "${area}"`).toContain(area)
    }
  })

  it('covers every area of the course journey', () => {
    // Matched against entry *titles* only, the same as the two blocks above.
    // Notes are titled by subject, so a title is the one part of an entry
    // that states what it is about; matching bodies too would let a renamed
    // entry keep satisfying this list on an incidental mention elsewhere,
    // which is how a coverage check ends up certifying nothing.
    //
    // Proving this can fail means retitling an entry, not deleting an area
    // from the list below: the list *is* the set of assertions, so removing
    // an entry removes a check rather than breaking one, and no arrangement
    // of `toContain` could make that go red. Renaming the contrast entry
    // fails this test with the missing area named — that is the proof, and
    // there is no subtractive one to add alongside it.
    const covered = entries('docs/notes/course-journey.md')
      .map((e) => e.title.toLowerCase())
      .join(' | ')
    for (const area of [
      'fixtures',
      'derivation',
      'grading',
      'queries',
      'journey',
      'lesson',
      'contrast',
    ]) {
      expect(covered, `no notes entry covers "${area}"`).toContain(area)
    }
  })
})
