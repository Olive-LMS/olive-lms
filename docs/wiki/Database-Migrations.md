# Database Migrations

`pnpm db:migrate`, and the same command as `migrate` in the
[production image](Production-Image#its-commands), can run while people are using
an installation. A migration
that locks a table for a minute stops everyone who needs that table for a
minute. One that removes a column breaks the release still running.

`pnpm check` refuses the changes that do either. It reads every migration after
the one `LAST_UNCHECKED_MIGRATION` names in `src/db/migration-check.ts`. This
page says how to write each change instead.

## The usual case

1. Change the schema in `src/db/schema/` and run `pnpm db:generate`.
2. Put a lock timeout at the top of the file it writes.
3. Run `pnpm check`, and rewrite whatever it refuses.

```sql
SET lock_timeout = '5s';--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "language" text DEFAULT 'en' NOT NULL;
```

Editing the SQL is expected. Drizzle compares the schema with the snapshot in
`src/db/migrations/meta/`, never with the SQL, so it does not write the
statement again. For SQL that belongs to no change of schema, start an empty
migration with `pnpm db:generate --custom --name=what_it_does`.

A table created in the same migration can be changed in any way, because nobody
is using it yet. Only the timeout is still needed.

## One transaction for all of them

Drizzle opens a transaction, runs every migration the database is missing, and
commits once at the end. Two things follow:

- A lock taken by one migration is held until the last one has finished.
- `CREATE INDEX CONCURRENTLY` fails, because Postgres does not allow it inside a
  transaction.

A migration can leave that transaction. `COMMIT` as its first statement saves
the migrations before it, each already recorded as done. It then has to `BEGIN`
another for Drizzle to go on in. Between the two, each statement takes effect on
its own. If one fails, the ones before it stay, the migration is not recorded,
and the next `pnpm db:migrate` runs it again from the top. So write it to be
safe to run twice.

## What is refused, and what to write

The name in brackets is the one the check prints.

### No lock timeout (`lock-timeout`)

A statement waiting for a lock makes everyone after it wait too. With a timeout
it gives up instead, and the migration can be run again. The check accepts any
timeout but zero, and does not judge the length. It has to come before the first
statement that is not `SET`, `COMMIT` or `BEGIN`.

### Rewriting a table (`table-rewrite`)

- A new column whose default calls a function, such as `gen_random_uuid()`.
  `now()` is fine: Postgres works it out once. Add the column without a default,
  set the default for new rows, and fill in the old rows separately.
- A new `serial`, identity or stored generated column.
- A change of a column's type. A few, such as `varchar` to `text`, rewrite
  nothing, but the SQL does not say what the old type was. Acknowledge those.
- `SET LOGGED`, `SET UNLOGGED`, `SET TABLESPACE`, `SET ACCESS METHOD`, `CLUSTER`
  and `VACUUM FULL`.

```sql
SET lock_timeout = '5s';--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "share_key" uuid;--> statement-breakpoint
ALTER TABLE "courses" ALTER COLUMN "share_key" SET DEFAULT gen_random_uuid();
```

### A required column with no default (`required-column`)

Adding one fails as soon as the table has a row. Give it a default, or let it be
null.

### An index on a table in use (`blocking-index`)

Building an index stops writes until it is done. If the generated file holds
other statements too, move the `CREATE INDEX` to a custom migration. Either way,
write it like this:

```sql
COMMIT;--> statement-breakpoint
SET lock_timeout = '5s';--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "courses_title_idx";--> statement-breakpoint
CREATE INDEX CONCURRENTLY "courses_title_idx" ON "courses" USING btree ("title");--> statement-breakpoint
BEGIN;
```

The `DROP` matters. A concurrent build that fails leaves a broken index behind,
and `IF NOT EXISTS` on the `CREATE` would keep it.

A unique or primary key constraint builds an index too. Build the index first,
then hand it over:

```sql
COMMIT;--> statement-breakpoint
SET lock_timeout = '5s';--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "courses_code_unique";--> statement-breakpoint
CREATE UNIQUE INDEX CONCURRENTLY "courses_code_unique" ON "courses" ("code");--> statement-breakpoint
BEGIN;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_code_unique" UNIQUE USING INDEX "courses_code_unique";
```

### A constraint checked at once (`blocking-constraint`)

Drizzle writes a foreign key or a `CHECK` so that Postgres reads every row before
it lets go of the table. Add ` NOT VALID` to the end of the generated statement.
New rows are checked from then on:

```sql
SET lock_timeout = '5s';--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_weeks_present" CHECK ("weeks" IS NOT NULL) NOT VALID;
```

Then check the old rows in the next migration, which may be in the same pull
request. The check also refuses a constraint that is never validated.

```sql
COMMIT;--> statement-breakpoint
BEGIN;--> statement-breakpoint
SET lock_timeout = '5s';--> statement-breakpoint
ALTER TABLE "courses" VALIDATE CONSTRAINT "courses_weeks_present";
```

Without the `COMMIT`, the lock from the first migration would still be held
during the second.

`SET NOT NULL` reads every row as well, unless a validated constraint already
says there is no null, which is what the two migrations above are for. A third
one finishes it:

```sql
SET lock_timeout = '5s';--> statement-breakpoint
ALTER TABLE "courses" ALTER COLUMN "weeks" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" DROP CONSTRAINT "courses_weeks_present";
```

### Dropping or renaming (`dropped-name`)

The old release goes on running while the migration does, and a Drizzle query
that lists no columns asks for every one in the schema. So a column or a table
goes in two releases:

1. Take it out of the schema and the code. Run `pnpm db:generate`, and replace
   the `DROP` it writes with `DROP NOT NULL` if the column was required and has
   no default, so that rows can be added without it.
2. In a later release, drop it in a custom migration.

The check cannot tell which release stopped using something, so it refuses every
`DROP TABLE`, `DROP COLUMN`, `DROP SCHEMA`, `SET SCHEMA` and rename until
somebody says so in the file:

```sql
SET lock_timeout = '5s';--> statement-breakpoint
-- migration-check: allow dropped-name because no release since 1.4 reads it
ALTER TABLE "courses" DROP COLUMN "old_code";
```

A rename has no safe form. Add the new name, copy, and drop the old one.

### SQL it cannot read (`unreadable-sql`)

What a `DO` block runs is not checked, so write the statements out.

## When the check is wrong for you

Put a comment on a line of its own above the statement, naming the rule and the
reason:

```sql
SET lock_timeout = '5s';--> statement-breakpoint
-- migration-check: allow table-rewrite because varchar to text rewrites nothing
ALTER TABLE "courses" ALTER COLUMN "summary" SET DATA TYPE text;
```

It covers that one statement and that one rule. One without a reason, or above a
statement that does not need it, fails the check. The reviewer decides whether
the reason is good.

Two mistakes cannot be allowed this way, because the migration would not work: a
`transaction` that is not opened and closed as above, or something concurrent
inside one.

## What it does not see

- How big a table is, or how long anything takes.
- A long `UPDATE` or `DELETE`, which locks every row it touches until the end.
- What a function or trigger does, and what `CASCADE` takes with it.
- Types: a new column whose type is a domain with a constraint rewrites the
  table.
- Partitions, triggers, views, and enum values.

## If a migration stops

`pnpm db:migrate` exits with status 1 and prints what Postgres said, on a
terminal or not:

```text
Migration 0006_course_language failed.
canceling statement due to lock timeout
Code: 55P03
Statement: ALTER TABLE "courses" ADD COLUMN "language" text;
```

The detail, hint and context follow the code when Postgres sends them. An error
raised by the final commit, such as a deferred foreign key, names no migration,
because it belongs to the transaction they share. After a lock timeout, run it
again.

It also stops, before changing anything, when the database has a migration that
the code does not:

```text
The database has 1 migration that this release does not know, so a newer release has migrated it. Run that release, or a later one.
```

On your own machine that usually means the database was migrated from another
branch. Go back to that branch, or
[start from nothing](Getting-Started#starting-from-nothing).
