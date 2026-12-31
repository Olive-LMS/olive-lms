# Continuous integration — engineering notes

## The checks on a pull request

**Audience:** Contributors changing what is checked, and anyone reading a red
build.

**Public surface:** `.github/workflows/ci.yml`; `.github/actions/setup`;
`pnpm check` and `pnpm test:e2e`; `E2E_PORT` and `E2E_PREBUILT`.

**What a reader must understand:** The work is split into jobs that run at the
same time: `static`, `unit` in three parts, `build`, and `e2e` in three parts
that all use the one build. `scope` looks at what changed. A change to
documentation alone skips the build and the browser tests, and nothing else is
ever skipped by guessing which tests a change affects.

The job called `ci` passes only when every other one has. It is the only name
the branch rules know, so jobs can be added or split without touching the
repository's settings. A job that was skipped or cancelled counts as failed.

`pnpm check` runs everything but the browser tests, with one command and the
same scripts. `E2E_PORT` gives a browser run its own port and database, so
several checkouts on one machine can test at once.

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
