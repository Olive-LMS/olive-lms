/**
 * Finds statements in a migration that would block, or break, an installation
 * people are using while it runs. `migration-check.test.ts` runs it over
 * `src/db/migrations/`, and the wiki page Database-Migrations says how to
 * write each change so that it passes.
 *
 * It reads SQL text and nothing else, for PostgreSQL 16. Where the text cannot
 * settle a question, such as whether a change of type rewrites the table, it
 * refuses, and the author answers in a comment that a reviewer can read:
 *
 *     -- migration-check: allow table-rewrite because one row per institution
 *
 * Drizzle runs every migration an installation is missing inside one
 * transaction, so a lock taken by one is held until the last has finished. A
 * migration leaves that transaction by opening with `COMMIT`, which also records
 * the migrations before it, and has to `BEGIN` another before it ends.
 */

/** The migrations up to this one have run on somebody's database and cannot be edited. */
export const LAST_UNCHECKED_MIGRATION = '0004_assignments_and_files'

const RULES = [
  'lock-timeout',
  'table-rewrite',
  'required-column',
  'blocking-index',
  'blocking-constraint',
  'dropped-name',
  'unreadable-sql',
] as const

type Rule = (typeof RULES)[number]

export interface Migration {
  name: string
  sql: string
}

export interface Finding {
  migration: string
  line: number
  /** `transaction` and `acknowledgement` are mistakes in the migration itself, so no comment allows them. */
  rule: Rule | 'transaction' | 'acknowledgement'
  message: string
}

export function describeFinding({ migration, line, rule, message }: Finding): string {
  return `${migration}.sql:${line} [${rule}] ${message}`
}

// Reading SQL

interface Token {
  kind: 'word' | 'name' | 'string' | 'number' | 'symbol'
  /** Lower case for a word, unquoted for a name or a string. */
  text: string
  line: number
}

interface Comment {
  text: string
  line: number
  /** Whether it has its line to itself. */
  alone: boolean
}

interface Statement {
  tokens: Token[]
  /** Those between the statement before and this one. */
  comments: Comment[]
  /** Statements Drizzle sends together share a number. */
  chunk: number
  line: number
}

const SPACE = /\s+/y
const LINE_COMMENT = /--[^\n]*/y
const ESCAPE_STRING = /e'((?:[^'\\]|\\[\s\S]|'')*)'/iy
const STRING = /(?:[bxn]|u&)?'((?:[^']|'')*)'/iy
const NAME = /(?:u&)?"((?:[^"]|"")*)"/iy
const DOLLAR_STRING = /\$((?:[a-z_\u0080-\uffff][\w\u0080-\uffff]*)?)\$([\s\S]*?)\$\1\$/iy
const WORD = /[a-z_\u0080-\uffff][\w$\u0080-\uffff]*/iy
const NUMBER = /\d[\w.]*|\.\d\w*/y

/** The end of a block comment, which may have others inside it. */
function endOfBlockComment(sql: string, start: number): number {
  let depth = 0
  for (let at = start; at < sql.length; at += 1) {
    const pair = sql.slice(at, at + 2)
    if (pair === '/*') depth += 1
    if (pair === '*/') depth -= 1
    if (pair === '/*' || pair === '*/') at += 1
    if (depth === 0) return at + 1
  }
  return -1
}

/** A string, a quoted name or a comment that starts on this line does not end. */
class Unreadable extends Error {
  constructor(readonly line: number) {
    super(`Line ${line} cannot be read`)
  }
}

function readStatements(sql: string): { statements: Statement[]; trailing: Comment[] } {
  const statements: Statement[] = []
  let tokens: Token[] = []
  let comments: Comment[] = []
  let line = 1

  // Drizzle splits on the marker wherever it is, before Postgres sees any of it.
  sql.split('--> statement-breakpoint').forEach((part, chunk) => {
    const end = () => {
      if (tokens.length === 0) return
      statements.push({ tokens, comments, chunk, line: tokens[0].line })
      tokens = []
      comments = []
    }
    const take = (pattern: RegExp, at: number) => {
      pattern.lastIndex = at
      return pattern.exec(part)
    }
    for (let at = 0; at < part.length;) {
      const started = line
      let length: number
      const add = (kind: Token['kind'], match: RegExpExecArray, text: string) => {
        tokens.push({ kind, text, line: started })
        return match[0].length
      }
      const note = (text: string) => {
        const before = part.slice(part.lastIndexOf('\n', at - 1) + 1, at)
        const firstInPart = !part.slice(0, at).includes('\n') && chunk > 0
        comments.push({ text, line: started, alone: before.trim() === '' && !firstInPart })
        return text.length
      }

      let match: RegExpExecArray | null
      if ((match = take(SPACE, at))) length = match[0].length
      else if ((match = take(LINE_COMMENT, at))) length = note(match[0])
      else if (part.startsWith('/*', at)) {
        const stop = endOfBlockComment(part, at)
        if (stop < 0) throw new Unreadable(started)
        length = note(part.slice(at, stop))
      } else if ((match = take(ESCAPE_STRING, at) ?? take(STRING, at))) {
        length = add('string', match, match[1].replaceAll("''", "'"))
      } else if ((match = take(NAME, at))) {
        length = add('name', match, match[1].replaceAll('""', '"'))
      } else if ((match = take(DOLLAR_STRING, at))) length = add('string', match, match[2])
      else if ((match = take(WORD, at))) length = add('word', match, match[0].toLowerCase())
      else if ((match = take(NUMBER, at))) length = add('number', match, match[0])
      else if (part[at] === "'" || part[at] === '"') throw new Unreadable(started)
      else {
        length = part.startsWith('::', at) ? 2 : 1
        if (part[at] === ';') end()
        else tokens.push({ kind: 'symbol', text: part.slice(at, at + length), line: started })
      }

      line += part.slice(at, at + length).split('\n').length - 1
      at += length
    }
    end()
  })
  return { statements, trailing: comments }
}

/** A position in a statement. Keywords match words only, never a quoted name spelt the same. */
class Reader {
  private at = 0
  constructor(private readonly tokens: Token[]) {}

  get rest(): Token[] {
    return this.tokens.slice(this.at)
  }

  /** Moves past the keywords if all of them come next. */
  take(keywords: string): boolean {
    const wanted = keywords.split(' ')
    if (!wanted.every((word, i) => isWord(this.tokens[this.at + i], word))) return false
    this.at += wanted.length
    return true
  }

  /** Moves past a name, with its schema unless that is `public`. */
  name(): string {
    const parts = [this.tokens[this.at]?.text ?? '']
    this.at += 1
    while (this.tokens[this.at]?.text === '.' && this.tokens[this.at + 1]) {
      parts.push(this.tokens[this.at + 1].text)
      this.at += 2
    }
    if (parts.length > 1 && parts[0] === 'public') parts.shift()
    return parts.join('.')
  }
}

const isWord = (token: Token | undefined, word: string) =>
  token?.kind === 'word' && token.text === word

const isSymbol = (token: Token | undefined, symbol: string) =>
  token?.kind === 'symbol' && token.text === symbol

/** Each token with how many brackets are open around it. */
function withDepth(tokens: Token[]): Array<{ token: Token; depth: number }> {
  let depth = 0
  return tokens.map((token) => {
    if (isSymbol(token, ')') || isSymbol(token, ']')) depth -= 1
    const here = { token, depth }
    if (isSymbol(token, '(') || isSymbol(token, '[')) depth += 1
    return here
  })
}

/** Splits at the commas that are not inside brackets. */
function splitAtCommas(tokens: Token[]): Token[][] {
  const parts: Token[][] = [[]]
  for (const { token, depth } of withDepth(tokens)) {
    if (depth === 0 && isSymbol(token, ',')) parts.push([])
    else parts[parts.length - 1].push(token)
  }
  return parts
}

/** Where the keywords are, outside any brackets, or -1. */
function indexOfKeywords(tokens: Token[], keywords: string): number {
  const wanted = keywords.split(' ')
  return withDepth(tokens).findIndex(
    ({ depth }, i) => depth === 0 && wanted.every((word, j) => isWord(tokens[i + j], word)),
  )
}

const has = (tokens: Token[], keywords: string) => indexOfKeywords(tokens, keywords) >= 0

// The parts of a column that decide what adding it costs

/** What can follow a default in a column definition. */
const AFTER_DEFAULT =
  'not null check unique primary references generated constraint collate deferrable initially'.split(
    ' ',
  )

function defaultOf(definition: Token[]): Token[] {
  const start = indexOfKeywords(definition, 'default') + 1
  if (start === 0) return []
  const rest = withDepth(definition.slice(start))
  const end = rest.findIndex(
    ({ token, depth }, i) =>
      i > 0 && depth === 0 && token.kind === 'word' && AFTER_DEFAULT.includes(token.text),
  )
  const value = rest.slice(0, end < 0 ? undefined : end).map(({ token }) => token)
  return isWord(value[0], 'null') ? [] : value
}

/** Functions that return one value for a whole statement, so Postgres stores it once. */
const STABLE_FUNCTIONS = [
  'now',
  'transaction_timestamp',
  'statement_timestamp',
  'current_timestamp',
  'localtimestamp',
]

/** The first function in a default that may return a different value for each row. */
function volatileCall(value: Token[]): string | null {
  for (const [i, token] of value.entries()) {
    if (!isSymbol(value[i + 1], '(')) continue
    if (token.kind !== 'word' && token.kind !== 'name') continue
    const before = value[i - 1]
    // `::numeric(10, 2)` and `::character varying(10)` are types, not calls.
    if (isSymbol(before, '::') || isWord(token, 'varying')) continue
    const qualified = isSymbol(before, '.') && value[i - 2]?.text !== 'pg_catalog'
    if (!qualified && STABLE_FUNCTIONS.includes(token.text)) continue
    return token.text
  }
  return null
}

const SERIAL_TYPE = /^(small|big)?serial$|^serial[248]$/

/** The column a `CHECK ("column" IS NOT NULL)` covers, when it says nothing else. */
function notNullColumn(constraint: Token[]): string | null {
  const start = constraint.findIndex((token) => isWord(token, 'check'))
  if (start < 0) return null
  const inside = constraint.slice(start + 1).filter((t) => !isSymbol(t, '(') && !isSymbol(t, ')'))
  const reader = new Reader(inside)
  const column = reader.name().split('.').pop()!
  if (!reader.take('is not null')) return null
  reader.take('not valid')
  return reader.rest.length === 0 ? column : null
}

// Checking

type Report = (rule: Finding['rule'], message: string) => void

interface Constraint {
  notNull: string | null
  valid: boolean
  /** Reports against the statement that added it. */
  report: Report
}

const UNITS: Record<string, number> = { us: 0.001, ms: 1, s: 1e3, min: 6e4, h: 3.6e6, d: 8.64e7 }

/** Whether a value for `lock_timeout` is one Postgres would act on: zero means wait for ever. */
function isTimeout(value: Token | undefined): boolean {
  if (value?.kind !== 'string' && value?.kind !== 'number') return false
  const match = /^\s*(\d+(?:\.\d+)?)\s*(us|ms|s|min|h|d)?\s*$/.exec(value.text)
  return match !== null && Math.round(Number(match[1]) * UNITS[match[2] ?? 'ms']) > 0
}

/** `BEGIN`, `COMMIT` and the rest, with the words that change nothing left out. */
function transactionCommand(tokens: Token[]): 'begin' | 'commit' | 'other' | null {
  const text = tokens.map((token) => (token.kind === 'word' ? token.text : '?')).join(' ')
  if (/^(begin( work| transaction)?|start transaction)$/.test(text)) return 'begin'
  if (/^(commit|end)( work| transaction)?$/.test(text)) return 'commit'
  return /^(begin|start transaction|commit|end|rollback|abort|prepare transaction)\b/.test(text)
    ? 'other'
    : null
}

const OUTSIDE =
  'It cannot run inside a transaction, and Drizzle opens one. Start the migration with COMMIT, end it with BEGIN, and put a statement breakpoint on each side of this'

/**
 * Checks migrations in the order they run, which matters: a constraint can be
 * added in one and validated in a later one.
 */
export function checkMigrations(migrations: Migration[]): Finding[] {
  const findings: Finding[] = []
  const constraints = new Map<string, Constraint>()
  const allowances = migrations.map((migration) => ({
    migration: migration.name,
    given: checkMigration(migration, constraints, findings),
  }))

  for (const [key, { valid, report }] of constraints) {
    if (valid) continue
    const name = key.split('\n')[1]
    report(
      'blocking-constraint',
      name
        ? `"${name}" is added NOT VALID and never validated. Add a migration that validates it.`
        : 'A constraint added NOT VALID needs a name, so that a later migration can validate it.',
    )
  }
  for (const { migration, given } of allowances) {
    for (const { line, rule, used } of given) {
      if (used) continue
      const message = `The statement below does not break ${rule}. Remove this.`
      findings.push({ migration, line, rule: 'acknowledgement', message })
    }
  }

  const order = migrations.map(({ name }) => name)
  return findings.sort(
    (a, b) => order.indexOf(a.migration) - order.indexOf(b.migration) || a.line - b.line,
  )
}

/** A comment that lets the statement below it break one rule. */
interface Allowance {
  rule: string
  line: number
  used: boolean
}

function checkMigration(
  { name: migration, sql }: Migration,
  constraints: Map<string, Constraint>,
  findings: Finding[],
): Allowance[] {
  let read: ReturnType<typeof readStatements>
  try {
    read = readStatements(sql)
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error
    const message = 'A string, a quoted name or a comment that starts here does not end.'
    findings.push({ migration, line: error.line, rule: 'unreadable-sql', message })
    return []
  }
  const { statements, trailing } = read

  const misplaced = (line: number, message: string) =>
    findings.push({ migration, line, rule: 'acknowledgement', message })

  function allowancesIn(comments: Comment[]): Allowance[] {
    return comments.flatMap(({ text, line, alone }) => {
      if (!/migration-check\s*:/i.test(text)) return []
      const rule = /^--\s*migration-check: allow ([a-z-]+) because \S/.exec(text)?.[1]
      if (rule && alone && RULES.some((known) => known === rule)) {
        return [{ rule, line, used: false }]
      }
      misplaced(
        line,
        `Write it on a line of its own above the statement, as "-- migration-check: allow <rule> because <reason>". The rules are ${RULES.join(', ')}.`,
      )
      return []
    })
  }

  const created = new Set<string>()
  // Drizzle's own transaction, one this migration opened, or none.
  let transaction: 'shared' | 'own' | 'none' = 'shared'
  let locksHeld = true
  let sessionTimeout = false
  let localTimeout: boolean | null = null
  let timeoutReported = false
  let lastChunk = -1
  const allowances: Allowance[] = []

  for (const [index, statement] of statements.entries()) {
    const { tokens, chunk, line } = statement
    const allowed = allowancesIn(statement.comments)
    allowances.push(...allowed)
    const report: Report = (rule, message) => {
      const allowance = allowed.find((given) => given.rule === rule)
      if (allowance) allowance.used = true
      else findings.push({ migration, line, rule, message })
    }

    // With no transaction open, what Drizzle sends together runs in one of its own.
    if (transaction === 'none' && chunk !== lastChunk) locksHeld = false
    lastChunk = chunk

    const command = transactionCommand(tokens)
    if (command) {
      if (command === 'commit' && index === 0) {
        transaction = 'none'
      } else if (command === 'begin' && transaction === 'none') {
        transaction = 'own'
        locksHeld = false
      } else {
        report(
          'transaction',
          'Only a COMMIT as the first statement and one BEGIN after it are understood here. Anything else would leave the migration half recorded.',
        )
      }
      continue
    }

    const reader = new Reader(tokens)
    const resets = reader.take('reset')
    if (resets || reader.take('set')) {
      const local = reader.take('local')
      reader.take('session')
      if (!reader.take('lock_timeout') && !(resets && reader.take('all'))) continue
      const works = !resets && isTimeout(reader.rest.at(-1))
      if (!local) {
        sessionTimeout = works
        localTimeout = null
      } else if (transaction !== 'none') localTimeout = works
      continue
    }

    if (!(localTimeout ?? sessionTimeout) && !timeoutReported) {
      timeoutReported = true
      report(
        'lock-timeout',
        "Nothing limits how long this waits for a lock, and everything else on the table waits behind it. Put SET lock_timeout = '5s'; above it.",
      )
    }

    checkStatement({
      tokens,
      report,
      created,
      constraints,
      outside:
        transaction === 'none' && statements.filter((other) => other.chunk === chunk).length === 1,
      canValidate: transaction !== 'shared' && !locksHeld && onlyValidates(tokens),
    })
    if (!onlyValidates(tokens)) locksHeld = true
  }

  if (transaction === 'none') {
    findings.push({
      migration,
      line: statements[statements.length - 1].line,
      rule: 'transaction',
      message: 'End with BEGIN. Drizzle records the migration, and runs the next one, after this.',
    })
  }

  for (const { line, text } of trailing) {
    if (/migration-check\s*:/i.test(text)) misplaced(line, 'There is no statement below this.')
  }

  return allowances
}

function alterations(tokens: Token[]): { table: string; actions: Token[][] } {
  const reader = new Reader(tokens)
  reader.take('alter table')
  reader.take('if exists')
  reader.take('only')
  const table = reader.name()
  const rest = isSymbol(reader.rest[0], '*') ? reader.rest.slice(1) : reader.rest
  return { table, actions: splitAtCommas(rest) }
}

const onlyValidates = (tokens: Token[]) =>
  new Reader(tokens).take('alter table') &&
  alterations(tokens).actions.every((action) => new Reader(action).take('validate constraint'))

interface Context {
  tokens: Token[]
  report: Report
  /** Tables this migration made, which nobody is using. */
  created: Set<string>
  constraints: Map<string, Constraint>
  /** Whether the statement runs in no transaction at all. */
  outside: boolean
  /** Whether a long scan here would hold no lock but its own. */
  canValidate: boolean
}

function checkStatement(context: Context): void {
  const { tokens, report, created, constraints, outside } = context
  const reader = new Reader(tokens)

  if (reader.take('do')) {
    report('unreadable-sql', 'What a DO block runs is not checked. Write the statements out.')
    return
  }

  if (reader.take('cluster') || (reader.take('vacuum') && tokens.some((t) => isWord(t, 'full')))) {
    report('table-rewrite', 'This rewrites the table while nobody can read it.')
    return
  }

  if (reader.take('reindex')) {
    if (!tokens.some((token) => isWord(token, 'concurrently'))) {
      report('blocking-index', 'This stops writes until it has finished. Use CONCURRENTLY.')
    } else if (!outside) report('transaction', `${OUTSIDE}.`)
    return
  }

  if (reader.take('drop')) {
    if (reader.take('index')) {
      if (reader.take('concurrently') && !outside) report('transaction', `${OUTSIDE}.`)
      return
    }
    const table = reader.take('table')
    if (!table && !reader.take('schema')) return
    reader.take('if exists')
    for (const part of splitAtCommas(reader.rest)) {
      const name = new Reader(part).name()
      if (!table || !created.has(name)) dropped(report, `"${name}"`)
      created.delete(name)
      for (const key of constraints.keys()) if (key.startsWith(`${name}\n`)) constraints.delete(key)
    }
    return
  }

  if (reader.take('create')) {
    const table = new Reader(
      tokens.filter((t) => !isWord(t, 'unlogged') && !isWord(t, 'temporary')),
    )
    if (table.take('create table') || table.take('create temp table')) {
      // With IF NOT EXISTS it may be a table that is already in use.
      if (!table.take('if not exists')) created.add(table.name())
      return
    }
    reader.take('unique')
    if (!reader.take('index')) return
    const concurrently = reader.take('concurrently')
    const on = new Reader(reader.rest.slice(indexOfKeywords(reader.rest, 'on') + 1))
    on.take('only')
    const name = on.name()
    if (concurrently && !outside) report('transaction', `${OUTSIDE}.`)
    if (!concurrently && !created.has(name)) {
      report(
        'blocking-index',
        `Nobody can write to "${name}" until the index is built. Build it CONCURRENTLY, in a migration of its own.`,
      )
    }
    return
  }

  if (reader.take('alter table')) checkAlterTable(context)
}

function dropped(report: Report, what: string): void {
  report(
    'dropped-name',
    `The release that is running may still use ${what}. Stop using it in one release and remove it in a later one, and say here which release stopped.`,
  )
}

function checkAlterTable({ tokens, report, created, constraints, canValidate }: Context): void {
  const { table, actions } = alterations(tokens)
  const isNew = created.has(table)
  const key = (constraint: string) => `${table}\n${constraint}`

  // Postgres drops before it does anything else in the same statement.
  const dropsFirst = [...actions].sort(
    (a, b) => Number(isWord(b[0], 'drop')) - Number(isWord(a[0], 'drop')),
  )
  for (const action of dropsFirst) {
    const reader = new Reader(action)

    if (reader.take('rename')) {
      if (reader.take('constraint')) continue
      if (reader.take('to')) {
        if (isNew) created.add(reader.name())
        else dropped(report, `the name "${table}"`)
      } else if (!isNew) {
        reader.take('column')
        dropped(report, `the name "${table}.${reader.name()}"`)
      }
      continue
    }

    if (reader.take('drop')) {
      const constraint = reader.take('constraint')
      if (!constraint) reader.take('column')
      reader.take('if exists')
      const name = reader.name()
      if (constraint) constraints.delete(key(name))
      else if (!isNew) dropped(report, `"${table}.${name}"`)
      continue
    }

    // Nothing below costs anything on a table nobody has filled yet.
    if (isNew) continue

    if (reader.take('validate constraint')) {
      const constraint = constraints.get(key(reader.name()))
      if (constraint) constraint.valid = true
      if (!canValidate) {
        report(
          'blocking-constraint',
          'This reads the whole table while the transaction holds the locks of the statements before it. Put it in a migration of its own that starts with COMMIT and BEGIN.',
        )
      }
      continue
    }

    if (reader.take('set schema')) {
      dropped(report, `the name "${table}"`)
      continue
    }
    if (
      ['set logged', 'set unlogged', 'set access method', 'set tablespace'].some((storage) =>
        reader.take(storage),
      )
    ) {
      report('table-rewrite', `This rewrites "${table}" while nobody can read it.`)
      continue
    }

    if (reader.take('alter')) {
      reader.take('column')
      const column = reader.name()
      if (reader.take('type') || reader.take('set data type')) {
        report(
          'table-rewrite',
          `Most changes of type rewrite "${table}" while nobody can read it. Add a column of the new type instead, and move to it over two releases.`,
        )
      } else if (reader.take('set not null')) {
        const proven = [...constraints].some(
          ([name, { notNull, valid }]) => valid && notNull === column && name.startsWith(key('')),
        )
        if (!proven) {
          report(
            'blocking-constraint',
            `This reads all of "${table}" while nobody else can. Add CHECK ("${column}" IS NOT NULL) NOT VALID, validate it in a later migration, and then this is instant.`,
          )
        }
      }
      continue
    }

    if (!reader.take('add')) continue

    if (reader.take('constraint')) addConstraint(reader.name(), reader.rest)
    else if (
      ['check', 'unique', 'primary', 'foreign', 'exclude'].some((kind) =>
        isWord(reader.rest[0], kind),
      )
    ) {
      addConstraint('', reader.rest)
    } else {
      reader.take('column')
      reader.take('if not exists')
      const column = reader.name()
      checkNewColumn(report, `"${table}.${column}"`, reader.rest)
    }
  }

  function addConstraint(name: string, definition: Token[]): void {
    if (has(definition, 'using index')) return
    const kind = definition[0]?.text
    if (kind === 'unique' || kind === 'primary') {
      report(
        'blocking-index',
        `This builds an index while nobody can read "${table}". Build a unique index CONCURRENTLY, then add the constraint USING INDEX.`,
      )
    } else if (kind === 'exclude') {
      report(
        'blocking-index',
        `This builds an index while nobody can read "${table}", and Postgres has no other way to add an exclusion constraint.`,
      )
    } else {
      const valid = !has(definition, 'not valid')
      constraints.set(key(name), { notNull: notNullColumn(definition), valid, report })
      if (valid) {
        report(
          'blocking-constraint',
          `This checks every row of "${table}" while nobody can write to it. Add it NOT VALID, and validate it in a later migration.`,
        )
      }
    }
  }
}

function checkNewColumn(report: Report, column: string, definition: Token[]): void {
  const value = defaultOf(definition)
  const call = volatileCall(value)
  const serial = definition[0]?.kind === 'word' && SERIAL_TYPE.test(definition[0].text)
  const generated = has(definition, 'generated')

  if (serial || generated) {
    report(
      'table-rewrite',
      `Postgres works out ${column} for every row, and rewrites the table to store it.`,
    )
  } else if (call) {
    report(
      'table-rewrite',
      `${call}() may give each row its own value, so Postgres rewrites the table to store ${column}. Add the column without a default, then set the default, which applies to new rows.`,
    )
  }
  if (has(definition, 'not null') && value.length === 0 && !serial && !generated) {
    report(
      'required-column',
      `${column} is required and has no default, so this fails as soon as the table has a row, and so does every insert from the release that is running. Give it a default, or let it be null.`,
    )
  }
  if (has(definition, 'unique') || has(definition, 'primary key')) {
    report(
      'blocking-index',
      `This builds an index on ${column} while nobody can read the table. Add the column, then build a unique index CONCURRENTLY.`,
    )
  }
  if (has(definition, 'check') || (has(definition, 'references') && value.length > 0)) {
    report(
      'blocking-constraint',
      `This checks ${column} in every row while nobody can use the table. Add the column, then the constraint NOT VALID.`,
    )
  }
}
