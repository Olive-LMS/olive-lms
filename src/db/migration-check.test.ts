// @vitest-environment node
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { describe, expect, it } from 'vitest'
import {
  checkMigrations,
  describeFinding,
  LAST_UNCHECKED_MIGRATION,
  type Finding,
  type Migration,
} from './migration-check'

const FOLDER = 'src/db/migrations'

/** The migrations Drizzle runs, which are the ones in its journal, in that order. */
function committedMigrations(): Migration[] {
  const journal = JSON.parse(readFileSync(`${FOLDER}/meta/_journal.json`, 'utf8')) as {
    entries: Array<{ tag: string }>
  }
  return journal.entries.map(({ tag }) => ({
    name: tag,
    sql: readFileSync(`${FOLDER}/${tag}.sql`, 'utf8'),
  }))
}

describe('the migrations in this repository', () => {
  it('block nobody', () => {
    const migrations = committedMigrations()
    const last = migrations.findIndex(({ name }) => name === LAST_UNCHECKED_MIGRATION)
    expect(last, `${LAST_UNCHECKED_MIGRATION} is not in the journal`).toBeGreaterThanOrEqual(0)

    const checked = new Set(migrations.slice(last + 1).map(({ name }) => name))
    const findings = checkMigrations(migrations).filter(({ migration }) => checked.has(migration))
    expect(
      findings.map(describeFinding),
      'docs/wiki/Database-Migrations.md says how to write each of these.',
    ).toEqual([])
  })
})

const TIMEOUT = "SET lock_timeout = '5s';--> statement-breakpoint\n"
const OUTSIDE = `COMMIT;--> statement-breakpoint\n${TIMEOUT}`
const BEGIN = '--> statement-breakpoint\nBEGIN;'

const numbered = (files: string[]): Migration[] =>
  files.map((sql, i) => ({ name: `${i + 1}`, sql }))

const check = (...files: string[]) => checkMigrations(numbered(files))
const rulesIn = (findings: Finding[]) => findings.map(({ rule }) => rule)

type Sample = [what: string, ...files: string[]]

const BLOCKING: Record<Exclude<Finding['rule'], 'acknowledgement'>, Sample[]> = {
  'lock-timeout': [
    ['none at all', 'ALTER TABLE "lessons" ADD COLUMN "a" text;'],
    ['zero, which waits for ever', "SET lock_timeout = '0s';\nDELETE FROM lessons;"],
    ['the default, which is zero', 'SET lock_timeout TO DEFAULT;\nDELETE FROM lessons;'],
    ['one that comes too late', "DELETE FROM lessons;\nSET lock_timeout = '5s';"],
    ['one in a comment', "-- SET lock_timeout = '5s';\nDELETE FROM lessons;"],
    ['another timeout', "SET statement_timeout = '5s';\nDELETE FROM lessons;"],
    ['one that is reset', `${TIMEOUT}RESET ALL;\nDELETE FROM lessons;`],
    [
      'a local one that ended with its transaction',
      `COMMIT;${BEGIN}--> statement-breakpoint\nSET LOCAL lock_timeout = '5s';--> statement-breakpoint\nDELETE FROM lessons;`,
      `COMMIT;--> statement-breakpoint\nSET LOCAL lock_timeout = '5s';--> statement-breakpoint\nDELETE FROM lessons;${BEGIN}`,
    ],
  ],
  'table-rewrite': [
    [
      'a different default for each row',
      `${TIMEOUT}ALTER TABLE "lessons" ADD COLUMN "a" uuid DEFAULT gen_random_uuid() NOT NULL;`,
    ],
    [
      'in mixed case, over several lines, with a comment in the middle',
      `${TIMEOUT}aLtEr /* a /* nested */ note */ TABLE only public.lessons\n  add a -- why\n  timestamptz\n  Default Clock_Timestamp();`,
    ],
    [
      'in the second action',
      `${TIMEOUT}ALTER TABLE lessons ADD a numeric(10, 2) DEFAULT 0, ADD b float DEFAULT (1 + random());`,
    ],
    [
      'a function of the same name in another schema',
      `${TIMEOUT}ALTER TABLE lessons ADD a timestamptz DEFAULT "app"."now"();`,
    ],
    ['a serial', `${TIMEOUT}ALTER TABLE lessons ADD COLUMN a BIGSERIAL NOT NULL;`],
    ['an identity', `${TIMEOUT}ALTER TABLE lessons ADD a int GENERATED ALWAYS AS IDENTITY;`],
    [
      'a stored column',
      `${TIMEOUT}ALTER TABLE lessons ADD a text GENERATED ALWAYS AS (upper(kind)) STORED;`,
    ],
    [
      'a change of type as Drizzle writes it',
      `${TIMEOUT}ALTER TABLE "lessons" ALTER COLUMN "ordinal" SET DATA TYPE bigint;`,
    ],
    ['a change of type', `${TIMEOUT}ALTER TABLE lessons ALTER ordinal TYPE bigint USING 1;`],
    ['another kind of storage', `${TIMEOUT}ALTER TABLE lessons SET UNLOGGED;`],
    ['a cluster', `${TIMEOUT}CLUSTER lessons USING lessons_pkey;`],
    ['a full vacuum', `${OUTSIDE}VACUUM (ANALYZE, FULL) lessons;${BEGIN}`],
  ],
  'required-column': [
    ['no default', `${TIMEOUT}ALTER TABLE "lessons" ADD COLUMN "a" text NOT NULL;`],
    ['a null default', `${TIMEOUT}ALTER TABLE lessons ADD a text DEFAULT NULL NOT NULL;`],
    [
      'a default only in the name and a comment',
      `${TIMEOUT}ALTER TABLE lessons ADD "default" text /* DEFAULT '' */ NOT NULL;`,
    ],
  ],
  'blocking-index': [
    ['as Drizzle writes it', `${TIMEOUT}CREATE INDEX "a" ON "lessons" USING btree ("kind");`],
    [
      'with a name that looks like the keyword',
      `${TIMEOUT}create unique index "concurrently" on "public"."lessons" (kind);`,
    ],
    [
      'after another statement on the same line',
      `${TIMEOUT}SELECT 1; CREATE INDEX a ON lessons (kind);`,
    ],
    [
      'on a table that may already be there',
      `${TIMEOUT}CREATE TABLE IF NOT EXISTS lessons (id text); CREATE INDEX a ON lessons (kind);`,
    ],
    [
      'on a table an earlier migration made',
      `${TIMEOUT}CREATE TABLE fresh (id text);`,
      `${TIMEOUT}CREATE INDEX a ON fresh (id);`,
    ],
    [
      'on a table with nearly the name of a new one',
      `${TIMEOUT}CREATE TABLE "a ""b""" (id text); CREATE INDEX a ON "a ""c""" (id);`,
    ],
    ['a reindex', `${TIMEOUT}REINDEX TABLE lessons;`],
    ['a unique constraint', `${TIMEOUT}ALTER TABLE "lessons" ADD CONSTRAINT "a" UNIQUE("kind");`],
    ['a primary key with no name', `${TIMEOUT}ALTER TABLE lessons ADD PRIMARY KEY (kind);`],
    ['a unique column', `${TIMEOUT}ALTER TABLE lessons ADD COLUMN a text UNIQUE;`],
    ['an exclusion', `${TIMEOUT}ALTER TABLE lessons ADD CONSTRAINT a EXCLUDE (kind WITH =);`],
  ],
  'blocking-constraint': [
    [
      'a foreign key as Drizzle writes it',
      `${TIMEOUT}ALTER TABLE "lessons" ADD CONSTRAINT "a" FOREIGN KEY ("kind") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;`,
    ],
    [
      'a check that only mentions the words',
      `${TIMEOUT}ALTER TABLE lessons ADD CONSTRAINT a CHECK (kind <> 'NOT VALID');`,
    ],
    ['a checked column', `${TIMEOUT}ALTER TABLE lessons ADD a int CHECK (a > 0);`],
    [
      'a reference with a default to look up',
      `${TIMEOUT}ALTER TABLE lessons ADD a text DEFAULT 'crs_1' REFERENCES courses;`,
    ],
    ['a column made required', `${TIMEOUT}ALTER TABLE "lessons" ALTER COLUMN "kind" SET NOT NULL;`],
    [
      'a column made required by a check that allows null',
      `${TIMEOUT}ALTER TABLE lessons ADD CONSTRAINT a CHECK (kind IS NOT NULL OR ordinal > 0) NOT VALID;`,
      `COMMIT;${BEGIN}\n${TIMEOUT}ALTER TABLE lessons VALIDATE CONSTRAINT a;`,
      `${TIMEOUT}ALTER TABLE lessons ALTER kind SET NOT NULL;`,
    ],
    [
      'a column made required as its check is dropped',
      `${TIMEOUT}ALTER TABLE lessons ADD CONSTRAINT a CHECK (kind IS NOT NULL) NOT VALID;`,
      `COMMIT;${BEGIN}\n${TIMEOUT}ALTER TABLE lessons VALIDATE CONSTRAINT a;`,
      `${TIMEOUT}ALTER TABLE lessons ALTER kind SET NOT NULL, DROP CONSTRAINT a;`,
    ],
    [
      'one never validated',
      `${TIMEOUT}ALTER TABLE lessons ADD CONSTRAINT a CHECK (kind <> '') NOT VALID;`,
    ],
    [
      'one validated in the transaction that added it',
      `${TIMEOUT}ALTER TABLE lessons ADD CONSTRAINT a CHECK (kind <> '') NOT VALID;`,
      `${TIMEOUT}ALTER TABLE lessons VALIDATE CONSTRAINT a;`,
    ],
    [
      'one validated in the statement that added it',
      `COMMIT;${BEGIN}\n${TIMEOUT}ALTER TABLE lessons ADD CONSTRAINT a CHECK (kind <> '') NOT VALID, VALIDATE CONSTRAINT a;`,
    ],
    [
      'one validated while the transaction holds another lock',
      `COMMIT;${BEGIN}\n${TIMEOUT}ALTER TABLE lessons ADD CONSTRAINT a CHECK (kind <> '') NOT VALID; ALTER TABLE lessons VALIDATE CONSTRAINT a;`,
    ],
  ],
  'dropped-name': [
    ['a column', `${TIMEOUT}ALTER TABLE "lessons" DROP COLUMN "kind";`],
    [
      'a column without the keyword',
      `${TIMEOUT}alter table if exists lessons drop if exists kind;`,
    ],
    ['a table', `${TIMEOUT}DROP TABLE "lessons" CASCADE;`],
    [
      'the second table',
      `${TIMEOUT}CREATE TABLE fresh (id text); DROP TABLE IF EXISTS fresh, lessons;`,
    ],
    ['a schema', `${TIMEOUT}DROP SCHEMA app;`],
    ['a renamed column', `${TIMEOUT}ALTER TABLE "lessons" RENAME COLUMN "kind" TO "type";`],
    ['a renamed table', `${TIMEOUT}ALTER TABLE lessons RENAME TO steps;`],
    ['a table moved to another schema', `${TIMEOUT}ALTER TABLE lessons SET SCHEMA app;`],
  ],
  'unreadable-sql': [
    ['a block', `${TIMEOUT}DO $$ BEGIN DROP TABLE lessons; END $$;`],
    ['a string that does not end', `${TIMEOUT}SELECT 'a;`],
    ['a comment that does not end', `${TIMEOUT}/* /* */ SELECT 1;`],
  ],
  transaction: [
    ['an index', `${TIMEOUT}CREATE INDEX CONCURRENTLY a ON lessons (kind);`],
    ['dropping an index', `${TIMEOUT}DROP INDEX CONCURRENTLY a;`],
    [
      'an index sent along with another statement',
      `COMMIT;--> statement-breakpoint\nSET lock_timeout = '5s'; CREATE INDEX CONCURRENTLY a ON lessons (kind);${BEGIN}`,
    ],
    ['one left closed', `${OUTSIDE}CREATE INDEX CONCURRENTLY a ON lessons (kind);`],
    ['a commit half way', `${TIMEOUT}DELETE FROM lessons;\nCOMMIT;\nBEGIN;`],
    ['a rollback', `ROLLBACK;`],
  ],
}

describe.each(Object.entries(BLOCKING))('%s', (rule, samples) => {
  it.each(samples)('refuses %s', (_what, ...files) => {
    expect(new Set(rulesIn(check(...files)))).toEqual(new Set([rule]))
  })
})

/** Run in this order on one database, so no two may use the same name. */
const SAFE: Sample[] = [
  [
    'columns with one default for every row',
    `sEt LoCaL Lock_Timeout To 5000;--> statement-breakpoint
ALTER TABLE lessons
  ADD COLUMN added_at timestamptz DEFAULT now() NOT NULL,
  ADD price numeric(10, 2) DEFAULT 0::numeric(10, 2) NOT NULL,
  ADD label varchar(9) NOT NULL DEFAULT 'a'::character varying(9),
  ADD IF NOT EXISTS tags text[] DEFAULT ARRAY['a', 'b']::text[] NOT NULL,
  ADD seen_on date DEFAULT (CURRENT_TIMESTAMP(0) AT TIME ZONE 'utc') NOT NULL,
  ADD parent text REFERENCES lessons;`,
  ],
  [
    'words that are only text, comments and names',
    `${TIMEOUT}-- DROP TABLE lessons;
/* CREATE INDEX a ON lessons (kind); /* nested */ DROP TABLE lessons; */
UPDATE "lessons" SET "kind" = 'it''s; DROP TABLE lessons;' WHERE "kind" = E'\\'; DROP TABLE lessons; --';--> statement-breakpoint
CREATE FUNCTION touch() RETURNS trigger LANGUAGE plpgsql AS $body$ BEGIN DROP TABLE lessons; RETURN new; END $body$;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "unique" text, ADD COLUMN "a ""not null"" check" text;`,
  ],
  [
    'a new table as Drizzle writes it',
    `${TIMEOUT}CREATE TABLE "quizzes" (
	"id" text PRIMARY KEY NOT NULL,
	"key" uuid DEFAULT gen_random_uuid() NOT NULL,
	"course_id" text NOT NULL,
	CONSTRAINT "quizzes_id_check" CHECK ("quizzes"."id" <> '')
);
--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_key_unique" UNIQUE("key");--> statement-breakpoint
CREATE INDEX "quizzes_course_id_idx" ON "public"."quizzes" USING btree ("course_id");--> statement-breakpoint
ALTER TABLE "quizzes" RENAME TO "tests";--> statement-breakpoint
ALTER TABLE "tests" DROP COLUMN "key";`,
  ],
  [
    'loosening a table',
    `${TIMEOUT}ALTER TABLE "lessons" ALTER COLUMN "ordinal" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "lessons" ALTER COLUMN "kind" SET DEFAULT 'video';--> statement-breakpoint
ALTER TABLE "lessons" DROP CONSTRAINT "lessons_kind_check";`,
  ],
  [
    'a constraint added and validated outside a transaction',
    `${OUTSIDE}ALTER TABLE lessons DROP CONSTRAINT IF EXISTS kind_check;--> statement-breakpoint
ALTER TABLE lessons ADD CONSTRAINT kind_check CHECK (kind NOT IN ('x', 'y')) NOT VALID;--> statement-breakpoint
ALTER TABLE lessons VALIDATE CONSTRAINT kind_check;${BEGIN}`,
  ],
  [
    'an index built again',
    `${OUTSIDE}CREATE INDEX CONCURRENTLY lessons_kind_idx ON lessons (kind);--> statement-breakpoint
REINDEX INDEX CONCURRENTLY lessons_kind_idx;${BEGIN}`,
  ],
  [
    'two exceptions, each with its reason',
    `${TIMEOUT}-- migration-check: allow dropped-name because no release has read it
-- migration-check: allow table-rewrite because there are twelve lessons
ALTER TABLE lessons DROP COLUMN old_code, ALTER ordinal TYPE bigint;`,
  ],
]

/** The examples in the wiki page, which are the way out this check promises. */
const DOCUMENTED = [
  ...readFileSync('docs/wiki/Database-Migrations.md', 'utf8').matchAll(/^```sql\n([\s\S]*?)^```/gm),
].map(([, sql]) => sql)

describe('what passes', () => {
  it.each(SAFE)('includes %s', (_what, ...files) => {
    expect(check(...files).map(describeFinding)).toEqual([])
  })

  it('includes every example in the wiki, in order', () => {
    expect(DOCUMENTED.length).toBeGreaterThan(0)
    expect(check(...DOCUMENTED).map(describeFinding)).toEqual([])
  })

  it('runs through Drizzle, on tables that have rows', { timeout: 60_000 }, async () => {
    const base = `CREATE TABLE courses (id text PRIMARY KEY, title text, code text, weeks int, old_code text, summary varchar(200));
--> statement-breakpoint
CREATE TABLE lessons (id text PRIMARY KEY, kind text CONSTRAINT lessons_kind_check CHECK (kind <> ''), ordinal int NOT NULL, old_code text);
--> statement-breakpoint
INSERT INTO courses VALUES ('crs_1', 'Botany', 'B1', 14), ('crs_2', 'Zoology', 'Z1', 7);
--> statement-breakpoint
INSERT INTO lessons VALUES ('les_1', 'video', 1), ('les_2', 'quiz', 2);`
    const migrations = numbered([base, ...DOCUMENTED, ...SAFE.flatMap(([, ...files]) => files)])

    const folder = mkdtempSync(path.join(tmpdir(), 'olive-migrations-'))
    const client = new PGlite()
    try {
      mkdirSync(`${folder}/meta`)
      for (const { name, sql } of migrations) writeFileSync(`${folder}/${name}.sql`, sql)
      const entries = migrations.map(({ name }, idx) => ({ idx, when: idx + 1, tag: name }))
      writeFileSync(`${folder}/meta/_journal.json`, JSON.stringify({ entries }))
      await migrate(drizzle(client), { migrationsFolder: folder })

      const recorded = await client.query('select 1 from drizzle.__drizzle_migrations')
      expect(recorded.rows).toHaveLength(migrations.length)
      const broken = await client.query(
        'select conname as name from pg_constraint where not convalidated union all select indexrelid::regclass::text from pg_index where not indisvalid',
      )
      expect(broken.rows).toEqual([])
    } finally {
      await client.close()
      rmSync(folder, { recursive: true })
    }
  })
})

describe('allowing an exception', () => {
  const drop = 'ALTER TABLE lessons DROP COLUMN kind;'
  const allow = '-- migration-check: allow dropped-name because release 2 stopped reading it'

  it('covers only the statement below it', () => {
    const findings = check(`${TIMEOUT}${allow}\n${drop}\nALTER TABLE lessons DROP COLUMN ordinal;`)
    expect(findings.map(({ rule, line }) => [rule, line])).toEqual([['dropped-name', 4]])
  })

  it('covers only the rule it names', () => {
    const findings = check(`${TIMEOUT}${allow}\nALTER TABLE lessons DROP kind, ADD a serial;`)
    expect(rulesIn(findings)).toEqual(['table-rewrite'])
  })

  it.each([
    ['gives no reason', `-- migration-check: allow dropped-name\n${drop}`],
    ['names no rule there is', `-- migration-check: allow dropped-names because x\n${drop}`],
    ['shares a line with the statement before', `SELECT 1; ${allow}\n${drop}`],
    ['shares a line with a breakpoint', `SELECT 1;--> statement-breakpoint ${allow}\n${drop}`],
    ['is a block comment', `/* migration-check: allow dropped-name because x */\n${drop}`],
  ])('does nothing if it %s', (_what, sql) => {
    expect(rulesIn(check(TIMEOUT + sql)).sort()).toEqual(['acknowledgement', 'dropped-name'])
  })

  it.each([
    ['the statement does not need it', `${allow}\nSELECT 1;`],
    ['it is there twice', `${allow}\n${allow}\n${drop}`],
    ['there is no statement below it', `SELECT 1;\n${allow}`],
  ])('is refused when %s', (_what, sql) => {
    expect(rulesIn(check(TIMEOUT + sql))).toEqual(['acknowledgement'])
  })
})

it('does not let a comment allow what would not run', () => {
  const sql = '-- migration-check: allow transaction because x\nDROP INDEX CONCURRENTLY a;'
  expect(rulesIn(check(TIMEOUT + sql)).sort()).toEqual(['acknowledgement', 'transaction'])
})

it('says where each problem is', () => {
  const [finding] = check(`${TIMEOUT}\n/* two\nlines */\nDROP TABLE\n"lessons";`)
  expect(describeFinding(finding)).toMatch(/^1\.sql:5 \[dropped-name\] .*"lessons"/)
})
