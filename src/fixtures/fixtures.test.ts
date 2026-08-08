import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'

/**
 * Keys whose values the UI computes. A fixture carrying one has stored an
 * answer in place of the facts the answer comes from, which is the defect
 * this fixture set exists to remove.
 *
 * `letter` is deliberately absent: a grading scheme's band letters are facts
 * it owns. A stored course grade would be called `grade`, which is banned.
 */
const BANNED = ['progress', 'percent', 'grade', 'pct', 'passed', 'dim', 'fade', 'state']

/** Extract a property name or throw if it is not a literal. */
const nameOf = (name: ts.PropertyName): string => {
  if (ts.isIdentifier(name) || ts.isStringLiteralLike(name) || ts.isNumericLiteral(name)) {
    return name.text
  }
  if (ts.isComputedPropertyName(name) && ts.isStringLiteralLike(name.expression)) {
    return name.expression.text
  }
  throw new Error(
    `fixtures may only declare literal property names, so that every key can be checked; ` +
      `found one built at runtime: ${name.getText()}`,
  )
}

/** Every property name declared in `source`, however it is written. Rejects dynamic keys. */
function keysIn(source: string): string[] {
  const file = ts.createSourceFile('probe.ts', source, ts.ScriptTarget.Latest, true)
  const keys: string[] = []

  const visit = (node: ts.Node): void => {
    if (ts.isShorthandPropertyAssignment(node)) {
      keys.push(node.name.text)
    } else if (
      ts.isPropertyAssignment(node) ||
      ts.isPropertySignature(node) ||
      ts.isPropertyDeclaration(node) ||
      ts.isGetAccessorDeclaration(node) ||
      ts.isSetAccessorDeclaration(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isMethodSignature(node)
    ) {
      keys.push(nameOf(node.name))
    }
    ts.forEachChild(node, visit)
  }

  visit(file)
  return keys
}

function bannedKeysIn(source: string): string[] {
  return [...new Set(keysIn(source).filter((k) => BANNED.includes(k)))].sort()
}

/** Scan a fixture file and throw with context if the scan fails. */
function scanFixtureFile(filename: string, source: string): string[] {
  try {
    return bannedKeysIn(source)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    throw new Error(`${filename}: ${message}`)
  }
}

describe('the key scanner', () => {
  it.each([
    ['plain', 'const x = { progress: 70 }'],
    ['quoted', 'const x = { "state": "done" }'],
    ['bracketed', "const x = { ['progress']: 70 }"],
    ['backticked', 'const x = { [`progress`]: 70 }'],
    ['spaced brackets', "const x = { [ 'progress' ]: 70 }"],
  ])('finds a banned key written as %s', (_form, source) => {
    expect(bannedKeysIn(source).length).toBe(1)
  })

  it('does not match a key that merely starts with a banned one', () => {
    expect(bannedKeysIn('const x = { progressNotes: "x", stateless: 1 }')).toEqual([])
  })

  it('ignores comments', () => {
    expect(bannedKeysIn('// progress: 70\nconst a = 1')).toEqual([])
  })

  it('does not mistake a URL in a string for a comment', () => {
    expect(bannedKeysIn('const u = "http://x"\nconst o = { progress: 1 }')).toEqual(['progress'])
  })

  it('finds shorthand properties', () => {
    expect(bannedKeysIn('const progress = 1; const x = { progress }')).toEqual(['progress'])
  })

  it('does not match array indices', () => {
    expect(bannedKeysIn('const items = []; items[0]: never')).toEqual([])
  })

  it('does not match member access like x.y', () => {
    expect(bannedKeysIn('const obj = {}; obj.progress: unknown')).toEqual([])
  })

  it.each([
    ['a getter', 'const x = { get progress() { return 70 } }'],
    ['a setter', 'const x = { set progress(v: number) {} }'],
    ['a method', 'const x = { progress() { return 70 } }'],
  ])('finds a banned key declared as %s', (_form, source) => {
    expect(bannedKeysIn(source)).toEqual(['progress'])
  })

  it.each([
    ['a template expression', 'const x = { [`${"progress"}`]: 70 }'],
    ['a variable', 'const k = "progress"; const x = { [k]: 70 }'],
  ])('refuses to scan a key built at runtime — %s', (_form, source) => {
    expect(() => bannedKeysIn(source)).toThrow(/literal property names/)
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
    const found = scanFixtureFile(file, readFileSync(`${FIXTURE_DIR}/${file}`, 'utf8'))
    expect(found, `${file} carries derived keys: ${found.join(', ')}`).toEqual([])
  })
})
