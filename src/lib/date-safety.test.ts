import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'

/**
 * Refuses any way of reading or building a calendar day or a time of day that
 * does not say whose clock it means.
 *
 * `src/lib/zoned-time.ts` is where an instant meets a calendar, and everything
 * in it takes the zone. What JavaScript offers instead reads either the zone of
 * the machine it runs on or UTC. Both look right to whoever wrote them, and both
 * put some institution's work in the wrong day or week.
 *
 * This reads the source, because a test built around one instant only catches
 * the mistake in the zones where that instant is on another day.
 */

/** `Date`'s own fields, in the machine's zone and in UTC. */
const FIELD =
  /^[gs]et(UTC)?(FullYear|Month|Date|Day|Hours|Minutes|Seconds)$|^(getTimezoneOffset|getYear|setYear)$/
/** `Date` written out. `toISOString` is not among them: it is how an instant is stored. */
const WRITTEN = /^to(UTC|GMT|Date|Time|Locale|LocaleDate|LocaleTime)String$/
const TIME_LIBRARY = /^(date-fns|@date-fns\/.+|temporal-.+|dayjs|luxon|moment.*)(\/.*)?$/
/** The pieces of `2026-03-05T19:59:00.000Z` that somebody would cut out of it. */
const PIECES = [
  '0,4',
  '0,7',
  '0,10',
  '0,16',
  '0,19',
  '5,7',
  '5,10',
  '8,10',
  '11,13',
  '11,16',
  '11,19',
]

/**
 * Everything in `source` that reads a clock without naming a zone, in order.
 *
 * `fileName` decides whether it is parsed as JSX. Given a `.ts` name, TypeScript
 * reads `<` as a type assertion, recovers without throwing, and returns a tree
 * missing most of a component, which would look like a clean file.
 */
function unzonedIn(source: string, fileName = 'probe.tsx'): string[] {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true)
  const found: string[] = []

  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node)) {
      const name = node.name.text
      const whole = node.getText()
      if (FIELD.test(name) || WRITTEN.test(name)) found.push(name)
      if (whole === 'Date.UTC' || whole === 'Temporal.Now') found.push(whole)
    }
    if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
      const name = node.argumentExpression.text
      if (FIELD.test(name) || WRITTEN.test(name)) found.push(name)
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const name = node.expression.name.text
      const given = node.arguments.map((argument) => argument.getText()).join()
      if (/^(slice|substring)$/.test(name) && PIECES.includes(given))
        found.push(`${name}(${given})`)
      if (name === 'split' && /^['"]T['"]$/.test(given)) found.push(`split(${given})`)
    }
    if (ts.isNewExpression(node) && node.expression.getText() === 'Date') {
      if ((node.arguments?.length ?? 0) > 1) found.push('new Date(year, month)')
    }
    if (ts.isNewExpression(node) || ts.isCallExpression(node)) {
      const options = node.arguments?.[1]
      const saysWhere =
        options !== undefined &&
        ts.isObjectLiteralExpression(options) &&
        options.properties.some((property) => property.name?.getText() === 'timeZone')
      if (/(^|\.)DateTimeFormat$/.test(node.expression.getText()) && !saysWhere) {
        found.push('DateTimeFormat without a zone')
      }
    }
    if (ts.isImportDeclaration(node)) {
      const from = (node.moduleSpecifier as ts.StringLiteral).text
      if (TIME_LIBRARY.test(from)) found.push(`import ${from}`)
    }
    // A time of day put after a day, as in `${day}T00:00:00.000Z`.
    if (ts.isStringLiteralLike(node) || ts.isTemplateMiddleOrTemplateTail(node)) {
      if (/^T\d\d:\d\d/.test(node.text)) found.push(node.text)
    }
    if (ts.isStringLiteralLike(node) && /^((Etc\/)?(UTC|GMT)|Z|Zulu)$/i.test(node.text)) {
      found.push(`'${node.text}'`)
    }
    ts.forEachChild(node, visit)
  }

  visit(file)
  return found
}

describe('the scanner', () => {
  it.each([
    ['a field in the machine’s zone', 'd.getFullYear()', 'getFullYear'],
    ['a field in UTC', 'new Date(iso).getUTCDay()', 'getUTCDay'],
    ['a field spaced from its call', 'd.getUTCDate ()', 'getUTCDate'],
    ['a field that may not be there', 'd?.getHours()', 'getHours'],
    ['a field looked up by name', "d['getUTCMonth']()", 'getUTCMonth'],
    ['a field being set', 'd.setUTCHours(0)', 'setUTCHours'],
    ['a field inside markup', '<time title={d.getMonth()} />', 'getMonth'],
    ['the machine’s offset', 'd.getTimezoneOffset()', 'getTimezoneOffset'],
    ['a day built in UTC', 'Date.UTC(2026, 4, 20)', 'Date.UTC'],
    ['a day built in the machine’s zone', 'new Date(2026, 4, 20)', 'new Date(year, month)'],
    ['a date written out', "d.toLocaleDateString('en')", 'toLocaleDateString'],
    [
      'a formatter that says no zone',
      "new Intl.DateTimeFormat('en')",
      'DateTimeFormat without a zone',
    ],
    [
      'a formatter with other options',
      "Intl.DateTimeFormat('en', { hour: 'numeric' })",
      'DateTimeFormat without a zone',
    ],
    ['a formatter in UTC', "Intl.DateTimeFormat('en', { timeZone: 'UTC' })", "'UTC'"],
    ['the day cut out of an instant', 'iso.slice(0, 10)', 'slice(0,10)'],
    ['the time cut out of an instant', 'iso.substring(11, 16)', 'substring(11,16)'],
    ['an instant cut in two', "iso.split('T')[0]", "split('T')"],
    ['midnight put after a day', '`${day}T00:00:00.000Z`', 'T00:00:00.000Z'],
    ['a time added to a day', "day + 'T23:59:00.000Z'", 'T23:59:00.000Z'],
    ['UTC given as the zone', "dayOf(iso, 'UTC')", "'UTC'"],
    ['the machine’s own clock', 'Temporal.Now.plainDateISO()', 'Temporal.Now'],
    ['a second date library', "import { format } from 'date-fns'", 'import date-fns'],
  ])('finds %s', (_what, source, name) => {
    expect(unzonedIn(source)).toEqual([name])
  })

  it.each([
    ['a comment', '// d.getFullYear()\nconst a = 1'],
    ['a sentence', 'const s = "d.getUTCDay() is refused"'],
    ['an instant being stored', 'new Date(ms).toISOString()'],
    ['an instant written in full', "const at = '2026-03-05T19:59:00.000Z'"],
    ['a formatter told where', "new Intl.DateTimeFormat('en', { timeZone })"],
    ['the first few of a list', 'rows.slice(0, 5)'],
  ])('leaves %s alone', (_what, source) => {
    expect(unzonedIn(source)).toEqual([])
  })

  it('finds everything wrong with a file', () => {
    expect(unzonedIn('d.getMonth(); d.getUTCDate()')).toEqual(['getMonth', 'getUTCDate'])
  })
})

/**
 * What is let through, and why. Nothing here turns somebody's instant into a day.
 * Each is listed call by call, so another in the same file is still refused.
 */
const ALLOWED: Record<string, string[]> = {
  // Where every other file comes to.
  'src/lib/zoned-time.ts': ['import temporal-polyfill'],
  // A choice, a default and a demo: zones being named, not read in.
  'src/lib/locale.ts': ["'UTC'", "'UTC'"],
  'src/db/schema/organizations.ts': ["'UTC'"],
  'src/db/demo.ts': ["'UTC'"],
  'src/i18n/institution.ts': ["'UTC'"],
  // The month calendar takes a day as a `Date` at midnight UTC and reads it back
  // there. It is given days that have already been worked out.
  'src/components/ui/calendar.tsx': ["'utc'"],
  'src/components/olive/planner/mini-calendar.tsx': [
    'Date.UTC',
    'Date.UTC',
    'getUTCFullYear',
    'getUTCMonth',
  ],
}

/** Every file under `src/` that runs in the application. */
const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .map((file) => `src/${file.replaceAll('\\', '/')}`)
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
  .filter((file) => !file.startsWith('src/test/'))

describe('the application', () => {
  it('is all read, screens as well as the server', () => {
    expect(files).toContain('src/lib/zoned-time.ts')
    expect(files).toContain('src/components/olive/planner/mini-calendar.tsx')
    expect(files).toContain('src/server/queries/planner.ts')
  })

  it('never reads a day or a time without saying in which zone', () => {
    const found = Object.fromEntries(
      files
        .map((file) => [file, unzonedIn(readFileSync(file, 'utf8'), file)] as const)
        .filter(([, offences]) => offences.length > 0),
    )
    expect(found, 'Use src/lib/zoned-time.ts, and pass it the institution’s zone.').toEqual(ALLOWED)
  })
})
