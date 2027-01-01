# Continuous integration — engineering notes

## The checks on a pull request

**Audience:** Contributors changing what is checked, and anyone reading a red
build.

**Public surface:** `.github/workflows/ci.yml`; `.github/actions/setup`;
`pnpm check` and `pnpm test:e2e`; `E2E_PORT` and `E2E_PREBUILT`.

**What a reader must understand:** The work is split into jobs that run at the
same time: `static`, `unit` in three parts, `build`, `e2e` in three parts that
all use the one build, and `image`, which builds the production image, migrates
an empty database with it and starts it. `scope` looks at what changed. A change
to documentation alone skips the builds and the browser tests, and nothing else
is ever skipped by guessing which tests a change affects.

The job called `ci` passes only when every other one has. It is the only name
the branch rules know, so jobs can be added or split without touching the
repository's settings. A job that was skipped or cancelled counts as failed.

`pnpm check` runs everything but the browser tests, with one command and the
same scripts. `E2E_PORT` gives a browser run its own ports and databases, so
several checkouts on one machine can test at once.

The browser suite starts three servers from the one build. The first holds the
demo. The second, 1000 ports higher, has a database with no accounts in it,
because `/setup` closes for good at the first account. The third, 2000 ports
higher, is the demo in a pseudo-locale: see `interface-text.md`.

**Gotchas:** `scope` refuses an edit to a migration that is already on the
branch being merged into, because somebody's database has run it. `static`
refuses a schema change without the migration for it. A failed browser test
leaves its trace in the run's `browser-failures` file: open it with
`pnpm exec playwright show-trace`.

**Why it is this way:** Many small pull requests a day only work if each one
hears back within minutes and learns everything that is wrong at once, so the
parts run side by side and none stops at its first failure. Running only the
tests a change seems to touch was rejected: several suites here read the whole
source, and a test nobody ran looks the same as one that passed.

**Wiki page this feeds:** Architecture-Overview.md

## Slow tests on a busy machine

**Audience:** Contributors writing a test, or reading one that timed out.

**Public surface:** Vitest's 5 second default for a test; `hookTimeout` and
`maxWorkers` in `vitest.config.ts`; `VITEST_MAX_WORKERS`; a `timeout` on a
`describe` or a test.

**What a reader must understand:** A test that is comfortable on an idle machine
can be many times slower when other test runs hold every core. These are the
costs that reach the default, and what each test does about its own:

- `toEqual` on a large byte array compares it one element at a time. The storage
  suite compares its 200,000 bytes with `Buffer.equals`.
- Hashing a password is slow on purpose, and so is checking one. The test of the
  sign-in limit counts all but the last allowed attempt with `allowAttempt`, and
  sends only that one and the refused one through the form.
- The date check parses only the files that name a local-timezone accessor,
  since a call has to name the one it calls.
- The architecture checks read and parse the source. Each file is parsed once,
  in `beforeAll`, and which part owns it is worked out once.
- The tests in `src/db/demo.test.ts` that load and clear the demo have a 30
  second timeout. Filling the in-process Postgres, and hashing and checking the
  password, are what they test, so there is nothing to leave out.

One run uses at most four workers, and never more than one fewer than the
machine has cores, which is what Vitest would take by itself. So the cap changes
nothing on a machine with five cores or fewer. `VITEST_MAX_WORKERS=7 pnpm test`
sets the number instead. The browser tests need no cap: Playwright takes half the
cores unless told otherwise.

**Gotchas:** Time a test while other runs are going, not only alone.
`--reporter=verbose` prints how long each one took. Preparation belongs in
`beforeAll` or `beforeEach`, which have the longer `hookTimeout`.

**Why it is this way:** Without a cap, each run on a machine takes nearly every
core, and a few at once leave each test a small share of one. A higher default
timeout would let every test grow slow without
anybody noticing, and would make a test that hangs take longer to say so. A
timeout beside the tests that need it says which they are and why.

**Wiki page this feeds:** none

## Migrations that would block an installation

**Audience:** Contributors writing a migration, and anyone changing the rules.

**Public surface:** `checkMigrations`, `describeFinding` and
`LAST_UNCHECKED_MIGRATION` from `src/db/migration-check.ts`; the comment
`-- migration-check: allow <rule> because <reason>`.

**What a reader must understand:** `src/db/migration-check.test.ts` reads the
migrations in Drizzle's journal, so the check runs with the unit tests, under
`pnpm check` and in the `unit` job. It works from the SQL text alone. Where the
text cannot answer, as with a change of type or whether a release still reads a
column, it refuses, and the author answers in a comment above the statement.

Drizzle runs all the missing migrations in one transaction. That decides several
rules: nothing concurrent works unless the migration opens with `COMMIT`, and
validating a constraint in a second migration helps only if that one starts with
`COMMIT` too.

**Gotchas:** A migration on `main` cannot be edited, so tightening a rule must
not refuse one that is already there. Move `LAST_UNCHECKED_MIGRATION` forward
when it would. The examples in the wiki page are run by the test, in order,
through Drizzle's migrator, on the small `courses` table the test sets up. The
test database is a newer Postgres than the one deployments use, so check a claim
about locking on `postgres:16`: with `client_min_messages` at `debug1`, it says
when it rewrites a table or reads all of one.

**Why it is this way:** Squawk is a maintained linter for the same purpose, and
is not used because it treats each file as its own transaction. It passes a
`VALIDATE CONSTRAINT` that shares Drizzle's transaction with the statement that
added the constraint, and refuses the `COMMIT` that makes a concurrent index
possible here. It also accepts an exception with no reason given.

**Wiki page this feeds:** Database-Migrations.md

## Merging

**Audience:** Maintainers.

**Public surface:** `.github/rulesets/main.json`.

**What a reader must understand:** The file is the rules for `main` in the form
GitHub imports, under Settings, Rules, Rulesets. GitHub does not read it from the
repository, so a change here does nothing until it is imported again. It asks
for a pull request, an approval from a code owner, the `ci` check, and squashing,
and it merges through a queue.

The queue tests each change on top of the ones ahead of it. A pull request does
not have to be brought up to date by hand each time another one lands.

**Gotchas:** Rulesets and the queue are not available to a private repository on
GitHub's free plan. Until the repository is public, none of this is enforced.

**Why it is this way:** Two changes can each be right and be wrong together. With
many open at once, a green result from before the last merge says little about
what `main` will be after this one.

**Wiki page this feeds:** none

## Code from strangers

**Audience:** Contributors editing a workflow.

**Public surface:** `.github/workflows/`; `.github/dependabot.yml`.

**What a reader must understand:** A pull request from a fork runs its own code
in these jobs. That is safe because the jobs have nothing worth taking: the token
can only read, no secret is passed in, and the machines are GitHub's and are
thrown away. Keep it that way:

- never `pull_request_target`, which would run a stranger's code with this
  repository's secrets;
- never a runner of our own;
- every action pinned to a commit, with its version beside it, since a tag can
  be moved to different code. Dependabot moves the pins.

**Why it is this way:** `security.yml` looks for known holes in dependencies and
for unsafe code. Neither can see a workflow that hands out a credential on
purpose.

**Wiki page this feeds:** none
