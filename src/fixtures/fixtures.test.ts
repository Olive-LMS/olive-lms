import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Keys whose values the UI computes. A fixture carrying one has stored an
 * answer in place of the facts the answer comes from, which is the defect
 * this fixture set exists to remove.
 *
 * `letter` is deliberately absent: a grading scheme's band letters are facts
 * it owns. A stored course grade would be called `grade`, which is banned.
 */
const BANNED = ['progress', 'percent', 'grade', 'pct', 'passed', 'dim', 'fade', 'state']

/** Every identifier appearing in `key:` position, comments removed. */
function keysIn(source: string): string[] {
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
  return [...stripped.matchAll(/(?:(?:^|[{,\s])(['"]?)([A-Za-z_$][\w$]*)\1|\[['"]?([A-Za-z_$][\w$]*)['"]?\])\s*:/g)].map((m) => m[2] || m[3])
}

function bannedKeysIn(source: string): string[] {
  return [...new Set(keysIn(source).filter((k) => BANNED.includes(k)))].sort()
}

describe('the key scanner', () => {
  it('finds a banned key', () => {
    expect(bannedKeysIn('{ progress: 70 }')).toEqual(['progress'])
  })

  it('finds a quoted banned key', () => {
    expect(bannedKeysIn('{ "state": "done" }')).toEqual(['state'])
  })

  it('does not match a key that merely starts with a banned one', () => {
    expect(bannedKeysIn('{ progressNotes: "x", stateless: 1 }')).toEqual([])
  })

  it('ignores line comments', () => {
    expect(bannedKeysIn('// progress: 70\nconst a = 1')).toEqual([])
  })

  it('ignores block comments', () => {
    expect(bannedKeysIn('/* progress: 70 */')).toEqual([])
  })

  it('does not mistake a URL for a comment', () => {
    expect(bannedKeysIn('const u = "http://x"\nconst o = { progress: 1 }')).toEqual(['progress'])
  })

  it('finds a key written in bracket notation', () => {
    expect(bannedKeysIn("{ ['progress']: 70 }")).toEqual(['progress'])
  })
})

const FIXTURE_DIR = resolve(process.cwd(), 'src/fixtures')
const fixtureFiles = readdirSync(FIXTURE_DIR).filter(
  (f) => f.endsWith('.ts') && !f.endsWith('.test.ts'),
)

describe('fixtures store facts', () => {
  it('has fixture files to scan', () => {
    expect(fixtureFiles.length).toBeGreaterThan(0)
  })

  it('finds keys in them, so a broken scanner cannot pass vacuously', () => {
    const all = fixtureFiles.flatMap((f) => keysIn(readFileSync(`${FIXTURE_DIR}/${f}`, 'utf8')))
    expect(all.length).toBeGreaterThan(20)
  })

  it.each(fixtureFiles)('%s stores no derived value', (file) => {
    const found = bannedKeysIn(readFileSync(`${FIXTURE_DIR}/${file}`, 'utf8'))
    expect(found, `${file} carries derived keys: ${found.join(', ')}`).toEqual([])
  })
})
