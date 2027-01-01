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

/** A call has to name its accessor, so a file that names none is not worth parsing. */
const NAMES_ONE = new RegExp(`\\b(${[...LOCAL_ACCESSORS].join('|')})\\b`)

/**
 * Every local-timezone accessor called in `source`, as the bare accessor
 * name (e.g. `getMonth`), one entry per call site. Walks a real AST rather
 * than matching text, so a call inside a comment or a string literal is
 * never mistaken for code, and `getUTCFullYear` — which is a different
 * identifier entirely, not `getFullYear` with a prefix — can never collide
 * with the accessor it's guarding against.
 *
 * `fileName` is what decides whether TypeScript parses the source as JSX:
 * given a `.ts` name it reads `<` as a type assertion, recovers from the
 * resulting syntax errors without throwing, and yields an AST missing most
 * of the file. A component's accessors would simply not be found. Callers
 * pass the real path so the extension carries that decision.
 */
function localAccessorsIn(source: string, fileName = 'probe.tsx'): string[] {
  if (!NAMES_ONE.test(source)) return []
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true)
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

  /**
   * The one thing that could blind this scan to a whole component gets a
   * case of its own: parsing JSX as if it were plain TypeScript. That
   * misparse throws nothing and reports nothing — it returns an empty list,
   * which reads exactly like a clean file.
   */
  it('finds an accessor called inside JSX', () => {
    expect(localAccessorsIn('const el = <time title={d.getMonth()} />', 'probe.tsx')).toEqual([
      'getMonth',
    ])
  })
})

/**
 * Every module under `src/` that isn't a test file. Test files are excluded
 * the same way `componentSources()` in `theme.test.ts` excludes them: this
 * guard protects production date arithmetic, not what a spec happens to
 * construct while asserting on it.
 *
 * The whole tree, not a list of the directories that hold date code today.
 * Naming roots means deciding, at the moment this guard was written, where
 * date arithmetic is allowed to appear — and a date computation that lands
 * outside them is not caught, it is simply not looked at, which reads the
 * same way in a passing run. Several files under `src/server/` and
 * `src/lib/` extract a calendar field from an instant (`weekNumberOf` and
 * `groupItemsIntoWeeks` in `grade-weeks.ts`; `timeSince`,
 * `formatEventTime`, and `weekOfTerm` in `format.ts`; the current-week
 * arithmetic in `server/queries/dashboard.ts`; `deriveNowLine` in
 * `server/derive/day-layout.ts`; the weekday and day-of-month labelling in
 * `server/queries/planner.ts`), and `src/components/` now holds one too
 * (`dateFromIso` in `planner/mini-calendar.tsx`) — every one of them through
 * the matching `getUTC*` accessor, which is what this guard exists to hold
 * in place. Most files under `src/` have no date question to get wrong at
 * all; this guard scans them anyway and correctly finds nothing, which costs
 * a directory walk and buys the guarantee that a date computation cannot
 * land somewhere unwatched.
 */
const SCAN_ROOTS = ['src']

/**
 * `.tsx` as well as `.ts`: the component tree is inside the scan now, and a
 * guard that walked past every file with markup in it would report a clean
 * tree while reading almost none of it.
 */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    const isSource = entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')
    const isTest = entry.name.endsWith('.test.ts') || entry.name.endsWith('.test.tsx')
    return isSource && !isTest ? [path] : []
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

  /**
   * Counting files is not enough on its own. Dropping `.tsx` from the walk
   * above still leaves hundreds of `.ts` modules in the list, so the count
   * check above would keep passing while every component went unread — the
   * shape of the blind spot this guard had before. Naming the component tree
   * explicitly is what makes that a failure.
   */
  it('reaches components, not only server and library modules', () => {
    expect(scannedFiles.some((f) => f.includes('/components/') && f.endsWith('.tsx'))).toBe(true)
  })

  it('never reads a date field through a local-timezone accessor', () => {
    const offenders: string[] = []
    for (const file of scannedFiles) {
      const source = readFileSync(file, 'utf8')
      for (const accessor of localAccessorsIn(source, file)) {
        offenders.push(`${relative(process.cwd(), file)}: ${accessor}`)
      }
    }
    expect(
      offenders,
      `local-timezone date accessor found — every date field must read through the matching getUTC* accessor instead:\n${offenders.join('\n')}`,
    ).toEqual([])
  })
})
