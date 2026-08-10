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

const noteFiles = readdirSync(resolve(process.cwd(), 'docs/notes')).filter((f) => f.endsWith('.md'))

/**
 * The wiki pages an entry names, or `null` when it declares it feeds none.
 *
 * A value may carry prose after its answer — `none — the contribution
 * workflow lives in …` — so only `.md` names are collected, and a leading
 * `none` settles the line whatever follows it.
 */
function wikiTargets(body: string): string[] | null {
  const value = body.split('**Wiki page this feeds:**')[1]?.split('\n')[0]?.trim() ?? ''
  if (value.startsWith('none')) return null
  return value.split(/[\s,]+/).filter((token) => token.endsWith('.md'))
}

/**
 * Every page an entry names has to resolve — all of them, not just the
 * first. Checking only the first token would be sound only if a target were
 * always a single name; it is not, since one line can name the page an
 * entry feeds and cross-reference a second page in the same breath.
 * Existence is all this can check, and existence was never the thing in
 * doubt: it still cannot verify that an entry feeds the page it claims to —
 * no test reads intent — so what it adds is narrow and worth being honest
 * about. A second target gets checked instead of silently ignored, which is
 * what makes naming two pages a usable answer rather than a way to smuggle
 * an unchecked name past the first one; and an entry that names nothing has
 * to say `none` rather than leaving the line blank, so "no page" stays a
 * decision someone made.
 */
function expectEveryTargetToResolve(notes: Array<{ title: string; body: string }>) {
  const pages = new Set(
    readdirSync(resolve(process.cwd(), 'docs/wiki')).filter((f) => f.endsWith('.md')),
  )
  for (const { title, body } of notes) {
    const targets = wikiTargets(body)
    if (targets === null) continue
    expect(targets, `"${title}" names no wiki page and does not say "none"`).not.toHaveLength(0)
    for (const target of targets) {
      expect(pages, `"${title}" points at ${target}, which is not in docs/wiki/`).toContain(target)
    }
  }
}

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

  it('points every entry at wiki pages that exist', () => {
    expectEveryTargetToResolve(notes)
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

  it('points every entry at wiki pages that exist', () => {
    // A pointer to a missing page is worse than none: it reads as "the
    // public docs cover this" when they do not. `none` stays legal — some
    // entries have no public counterpart — but a name has to resolve.
    expectEveryTargetToResolve(notes)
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

/**
 * Comments and documents in this repository describe the code: what it does,
 * and why it is built this way. They do not describe the making of it.
 *
 * The rule matters because this repository is public. A reader arrives with
 * the tree as it stands and no memory of how it got there, so a sentence
 * about an authoring session — "an earlier version of this test", "caught in
 * review", "a first pass at this" — points at something they cannot see and
 * could not act on if they could. It also decays: it describes a state of
 * the file that the next commit makes untrue, while a statement about what
 * the code does stays checkable against the code. The reader's question is
 * always "what does this do, and why", and every sentence that answers a
 * different one costs them the attention they came with.
 *
 * The patterns below are exact phrasings, and a phrase list reaches no
 * further than its entries — it cannot recognise a wording nobody has
 * written. What it buys is that each phrasing it holds cannot reappear
 * unnoticed. Reading the prose is still the whole check; this narrows what
 * that read has to catch.
 */
const PROCESS_LANGUAGE: readonly RegExp[] = [
  /\ban? earlier version of (this|the)\b/i,
  /\ba first version of (this|the)\b/i,
  /\ba first pass (at|over) this\b/i,
  /\bmissed in the first pass\b/i,
  /\bcaught in review\b/i,
  /\bin review and corrected\b/i,
  /\bnothing left for a reviewer\b/i,
  /\buntil a (human|reviewer) (read|found)\b/i,
  /\bwas checked, not assumed\b/i,
  /\bwent through two versions before landing\b/i,
  /\bas required by the (brief|spec|task)\b/i,
]

// `.css` is on this list because `theme.css` carries as much prose as most
// modules here do — the reasoning behind a token's value lives in a comment
// beside it — and a rule about what comments may say has no reason to stop
// at a file extension.
const SCAN_EXTENSIONS = new Set(['.ts', '.tsx', '.md', '.css'])
// This file necessarily quotes the phrases above as data for the patterns
// themselves; scanning it would only ever find its own list.
const SELF = 'docs/docs.test.ts'

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(resolve(process.cwd(), dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`
    if (entry.isDirectory()) {
      sourceFiles(rel, out)
    } else if (SCAN_EXTENSIONS.has(entry.name.slice(entry.name.lastIndexOf('.'))) && rel !== SELF) {
      out.push(rel)
    }
  }
  return out
}

describe('process-language sweep', () => {
  it('contains no sentence, in src/, docs/, or e2e/, describing how the code was written rather than what it does', () => {
    const hits: string[] = []
    for (const dir of ['src', 'docs', 'e2e']) {
      for (const file of sourceFiles(dir)) {
        const text = read(file)
        for (const pattern of PROCESS_LANGUAGE) {
          const match = text.match(pattern)
          if (match) hits.push(`${file}: ${JSON.stringify(match[0])}`)
        }
      }
    }
    expect(hits, `process-language found:\n${hits.join('\n')}`).toEqual([])
  })
})
