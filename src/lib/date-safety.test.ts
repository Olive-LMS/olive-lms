import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'

/**
 * Guards every date-handling module against local-timezone accessors, the
 * same way `fixtures.test.ts` guards fixture keys and
 * `data-slot-convention.test.ts` guards a DOM attribute: by reading source,
 * not by constructing a `Date` and hoping the machine running the suite
 * happens to sit in a zone that exposes the bug.
 *
 * `weekNumberOf` in `grade-weeks.ts`, and every function in `format.ts` that
 * resolves a calendar day, exist because the same instant reads as a
 * different calendar day depending on the reader's timezone — a bare due
 * date read through `getMonth`/`getDate` instead of `getUTCMonth`/
 * `getUTCDate` moves an item into the wrong week for roughly half the
 * world's readers, and is invisible on a UTC-zoned CI runner and on most
 * contributors' own machines. A regression test built around one boundary
 * date only catches this if whatever machine runs it happens to sit on the
 * wrong side of UTC at the moment it runs — most runs would pass by
 * accident, silently, forever. Reading the source instead makes the answer
 * independent of wherever the suite executes.
 */

const LOCAL_ACCESSORS = new Set([
  'getFullYear',
  'getMonth',
  'getDate',
  'getDay',
  'getHours',
  'getMinutes',
  'getSeconds',
])

/**
 * Every local-timezone accessor called in `source`, as the bare accessor
 * name (e.g. `getMonth`), one entry per call site. Walks a real AST rather
 * than matching text, so a call inside a comment or a string literal is
 * never mistaken for code, and `getUTCFullYear` — which is a different
 * identifier entirely, not `getFullYear` with a prefix — can never collide
 * with the accessor it's guarding against.
 */
function localAccessorsIn(source: string): string[] {
  const file = ts.createSourceFile('probe.ts', source, ts.ScriptTarget.Latest, true)
  const found: string[] = []

  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      LOCAL_ACCESSORS.has(node.expression.name.text)
    ) {
      found.push(node.expression.name.text)
    }
    ts.forEachChild(node, visit)
  }

  visit(file)
  return found
}

describe('the local-accessor scanner', () => {
  it.each([
    ['a bare call', 'd.getFullYear()'],
    ['spaced before the parens', 'd.getMonth ()'],
    ['mid-expression', 'const y = d.getDate() + 1'],
    ['chained off a constructor', 'new Date(iso).getDay()'],
  ])('finds a local accessor written as %s', (_form, source) => {
    expect(localAccessorsIn(source).length).toBeGreaterThan(0)
  })

  it('does not mistake a UTC accessor for the local one it shares a suffix with', () => {
    // `getUTCFullYear` is not `getFullYear` with anything appended or
    // prepended — `UTC` sits spliced in the middle — so it is not a
    // substring match away from colliding with the accessor this guard is
    // watching for. What the two names do share is `FullYear` as a common
    // suffix, which is enough to trip a scanner that matched on that
    // fragment instead of the exact accessor name. An AST-based scan never
    // faces the question: `getUTCFullYear` and `getFullYear` are two
    // distinct identifiers, compared whole, not two strings one of which
    // might contain the other. Kept as its own case anyway: it is the one
    // collision a text-based rewrite of this scanner would most plausibly
    // reintroduce, and it is exactly the mistake this guard exists to catch
    // in the code it scans.
    expect(
      localAccessorsIn('d.getUTCFullYear(); d.getUTCMonth(); d.getUTCDate(); d.getUTCHours()'),
    ).toEqual([])
  })

  it('ignores a call named inside a comment', () => {
    expect(localAccessorsIn('// call d.getFullYear() here\nconst a = 1')).toEqual([])
  })

  it('ignores a call named inside a string literal', () => {
    expect(localAccessorsIn('const s = "d.getFullYear()"')).toEqual([])
  })

  it('finds more than one accessor in the same file', () => {
    expect(localAccessorsIn('d.getMonth(); d.getDate();').sort()).toEqual(['getDate', 'getMonth'])
  })
})

/**
 * Every module under `src/server/` and `src/lib/` that isn't a test file.
 * Test files are excluded the same way `componentSources()` in
 * `theme.test.ts` excludes them: this guard protects production date
 * arithmetic, not what a spec happens to construct while asserting on it.
 *
 * `src/server/` and `src/lib/` are where every date computation in this
 * codebase currently lives. Five files under these roots extract a calendar
 * field from an instant: `weekNumberOf` and `groupItemsIntoWeeks` in
 * `grade-weeks.ts`; `formatRelative`, `formatEventTime`, and
 * `formatWeekLabel` in `format.ts`; the current-week arithmetic in
 * `server/queries/dashboard.ts`; `deriveNowLine` in
 * `server/derive/day-layout.ts`; and the weekday/day-of-month labelling in
 * `server/queries/planner.ts` — every one of them already through the
 * matching `getUTC*` accessor, which is exactly what this guard exists to
 * hold in place. Other files under these roots only ever compare raw
 * millisecond instants through `Date.parse` (`server/derive/unit-state.ts`,
 * `server/queries/course-detail.ts`, among others) and so have no
 * local-vs-UTC question to get wrong at all — this guard still scans them,
 * and correctly finds nothing. Scanning both trees whole, rather than
 * naming only today's known offenders' files, is what makes this guard
 * catch a module that does not exist yet: a new file dropped into either
 * tree is scanned the moment it lands, with no second step to remember.
 */
const SCAN_ROOTS = ['src/server', 'src/lib']

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [path] : []
  })
}

const scannedFiles = SCAN_ROOTS.flatMap((root) => sourceFiles(resolve(process.cwd(), root)))

describe('date arithmetic stays UTC-safe', () => {
  /**
   * A guard that scans nothing passes on every run, indistinguishable from a
   * guard that scanned real files and found them clean — the same failure
   * mode `fixtures.test.ts`'s "has fixture files to scan" and
   * `data-slot-convention.test.ts`'s "discovers at least one exported
   * component" both guard against. If `SCAN_ROOTS` is ever mistyped, or
   * every file under it renamed to end in `.test.ts`, this fails loudly
   * rather than letting the check below pass by vacuum.
   */
  it('has date-handling modules to scan', () => {
    expect(scannedFiles.length).toBeGreaterThan(0)
  })

  it('never reads a date field through a local-timezone accessor', () => {
    const offenders: string[] = []
    for (const file of scannedFiles) {
      const source = readFileSync(file, 'utf8')
      for (const accessor of localAccessorsIn(source)) {
        offenders.push(`${relative(process.cwd(), file)}: ${accessor}`)
      }
    }
    expect(
      offenders,
      `local-timezone date accessor found — every date field must read through the matching getUTC* accessor instead:\n${offenders.join('\n')}`,
    ).toEqual([])
  })
})
