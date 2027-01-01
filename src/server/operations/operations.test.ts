import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * An operation is called by whatever needs its work done, and not every caller
 * is a server action that has already asked who is there.
 */
const files = readdirSync('src/server/operations').filter(
  (f) => f.endsWith('.ts') && !f.endsWith('.test.ts'),
)
const read = (file: string) => readFileSync(`src/server/operations/${file}`, 'utf8')

const operations = files.flatMap((file) =>
  read(file)
    .split(/^export async function /m)
    .slice(1)
    .map((source) => ({ name: source.slice(0, source.indexOf('(')), source })),
)

const SIGNATURE =
  /^\w+\(\s*actor: Actor,\s*input: [^\n]+,\s*_?now: string,?\s*\): Promise<Result<.+>> \{\n/

/**
 * Looks up what the input names, as this actor, and stops when there is
 * nothing. What belongs to the whole institution is for its administrators.
 */
const CHECK =
  /^ {2}(const (\w+) = await (openLesson|openAssignment|managedAccount|taughtCourse|mayUpload)\(actor[.,][^\n]*\n {2}if \(!\2\)|if \(actor\.role !== 'admin'\)) return refused\(/

/** What only exists while a request is being answered. */
const REQUEST =
  /from '(next|next\/.*|next-intl(\/.*)?|react|@\/server\/(clock|form|auth\/.*)|\.\.\/(clock|form|auth\/.*))'/

describe('operations', () => {
  it('are found', () => {
    expect(operations.length).toBeGreaterThan(0)
  })

  it.each(operations)('$name takes an actor, an input and now, and checks first', ({ source }) => {
    const signature = SIGNATURE.exec(source)
    expect(signature, 'signature').not.toBeNull()
    expect(source.slice(signature![0].length)).toMatch(CHECK)
  })

  it.each(files)('%s needs no request', (file) => {
    const imports = read(file).match(/^import (?!type )[\s\S]*? from '.*'$/gm) ?? []
    expect(imports.filter((statement) => REQUEST.test(statement))).toEqual([])
  })
})
