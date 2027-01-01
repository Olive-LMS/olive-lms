# Production image — engineering notes

## Building and checking the image

**Audience:** Self-hosters, and contributors changing how Olive is built or
started.

**Public surface:** `Dockerfile`; `.dockerignore`; `pnpm check:image [platform]`
from `scripts/check-image.ts`; the `image` job in `.github/workflows/ci.yml`;
`NEXT_OUTPUT`. What the image is run with is in the next entry.

**What a reader must understand:** The first stage installs the locked
dependencies and runs `pnpm build` with `NEXT_OUTPUT=standalone`, which makes Next
write a server and the files it was found to need. The last stage copies that, the
static files and `public/` onto a clean base, with the worker that the same build
writes to `.next/worker.cjs`, the migrations and the commands of the next
entry. The worker is one file that holds everything it imports, because Next copies
only what the web server needs.

Nothing about an installation is known while the image builds. Every setting goes
through `getEnv()` when the server runs, and the build step has no environment to
read: a page that needs one while it is built fails the build. Pages avoid that by
asking for the request first. `getCurrentUser()` calls `headers()` before
anything else, and `/setup` calls `connection()`; either tells Next to leave the
page for run time. No variable is called `NEXT_PUBLIC_`, and none may be, because
Next writes those into the browser's files at build time.

**How to use it:** `docs/wiki/Production-Image.md` has the commands.

**Gotchas:** `.dockerignore` leaves out everything and names what the build reads.
A new file at the root that the build needs has to be added there.

The build step has `--network=none`, so a dependency that downloads something
while building fails there and not on a machine without a connection.

The image optimizer is off (`images.unoptimized` in `next.config.ts`), and
`pnpm.ignoredOptionalDependencies` in `package.json` keeps `sharp`, which only the
optimizer uses here, from being installed. Both are needed: Next answers
`/_next/image` with the original picture when `sharp` is missing. `next/image`
then writes the file's own address, so give it files that are already the size
they are shown at.

`NEXT_OUTPUT` is set by the Dockerfile alone. Next warns that `next start` does
not support a standalone build, and `pnpm start` is how the browser tests run.

Next makes keys of its own in every build, for preview mode and for values that a
server action written inside a component captures. Whoever has the image has
them. Olive uses neither. Before it does, set
`NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` at run time for the second.

The `image` job checks `linux/amd64`, which is what GitHub's runner is.
`linux/arm64` is checked by running `pnpm check:image linux/arm64`, natively on a
Mac with Apple silicon. Run it after changing the Dockerfile or the base image.

**Why it is this way:** The base is `node:24.21.0-trixie-slim`, pinned by tag and
digest: the tag says what it is, the digest keeps it from changing. Dependabot
moves both, up to the last major version `engines` allows, which
`scripts/dependabot.test.ts` checks. Debian and not Alpine, because Node 24 lists
Debian's C library among the platforms it supports fully on both processors, and
Alpine's on amd64 alone, a tier lower. Node runs as the first process and not
through `pnpm`, so the signal Docker sends to stop a container reaches the server,
which finishes the requests it has.

**Wiki page this feeds:** Production-Image.md

## Migrating from the image, and refusing the wrong database

**Audience:** Self-hosters, and contributors changing how Olive starts or how
migrations are applied.

**Public surface:** `migrate` in the image, which is `src/db/migrate.ts`;
`worker` in the image, which is the check and then `.next/worker.cjs`;
`src/db/check-at-start.ts`; `getMigrationState(db)` and `describeMismatch(state)`
from `src/db/migration-state.ts`.

**What a reader must understand:** Drizzle records each migration it applies in
`drizzle.__drizzle_migrations`, with the `when` of its entry in
`src/db/migrations/meta/_journal.json`. `getMigrationState` compares the two and
answers with the names of the `pending` ones and the number of `unknown` ones,
which only a newer release can have put there. The journal is part of the
compiled code, so the answer does not depend on a file being found.

The image's start command, and its `worker`, give `check-at-start` to Node's
`--import`. Node waits for it before it loads anything else, so a refusal comes
before the port opens or a job is taken. It costs one connection and one query,
and runs once. A database it cannot read is refused too, because nothing is known
about it.

`applyMigrations` makes the same comparison first and refuses a database with an
unknown migration. Drizzle's migrator would report success there and do nothing.

**How to use it:** `describeMismatch(await getMigrationState(getDb()))` is null
when the code and the database match, and otherwise says what to do. It works in
the running application as well as at the start.

**Gotchas:** Only the image checks. `pnpm start`, `pnpm dev` and `pnpm worker`
use whatever the database has.

Drizzle applies a migration only if its `when` is later than the last one the
database has. One that is out of order would stay pending for good, so
`src/db/migration-state.test.ts` requires each to be later than the one before.

`migrate` finds its SQL in `src/db/migrations` under the working directory, which
is `/app` in the image. Two at once are not kept apart: nothing takes a lock.

esbuild puts `migrate` and the check in one file each, with the packages they
need. A package that reads files of its own when it runs would not work there.

**Why it is this way:** Next traces only what the server imports, so Drizzle's
migrator is not among the packages in the image. Installing the production
dependencies again would bring all of them for the sake of two. Migrating when
the server starts was rejected: a migration is for the operator to time, and
several servers starting together would each try. The check is not in
`src/instrumentation.ts`, which Next runs once the port is already open.

`migrate` is a program on the path and not an entrypoint of Olive's own. The base
image's entrypoint runs whatever program it is given.

**Wiki page this feeds:** Production-Image.md, Database-Migrations.md

## Liveness and readiness

**Audience:** Self-hosters, whoever puts a load balancer or a monitor in front of
Olive, and contributors changing what the server depends on.

**Public surface:** `GET /api/health/live` and `GET /api/health/ready`, whose
paths are `LIVENESS_PATH` and `READINESS_PATH` in `src/lib/routes.ts`;
`checkReadiness()` and `CHECK_TIMEOUT_MS` from `src/server/health/readiness.ts`;
the image's `HEALTHCHECK`.

**What a reader must understand:** `checkReadiness` answers with the codes of the
checks that failed: `database`, `storage` or `migrations`, and none when the
server is ready. It asks the database for `select 1` and, only if that answers,
compares migrations with `getMigrationState`. Beside that it writes and deletes a
file through the storage adapter. Each step has `CHECK_TIMEOUT_MS`.

These are the only handlers that answer without asking who is there.
`src/app/access.test.ts` names the two files, and allows each nothing but a
`GET`.

**How to use it:** `docs/wiki/Production-Image.md` has the answers and what to
point at them. Something new that the server cannot work without belongs in
`checkReadiness`, with a code of its own.

**Gotchas:** Anyone can ask, so an answer carries codes and never an error's
text, and what went wrong is not kept. Running the checks costs a write to
storage, so requests that arrive while they run share one answer.

A check that times out is given up on, not cancelled: the query or the write goes
on until its driver ends it.

A database that a newer release has migrated fails `migrations`, which the older
server does while an upgrade is under way.

**Why it is this way:** The image's `HEALTHCHECK` asks for liveness. What acts on
an unhealthy container replaces it, which mends no database, and the start check
refuses a new one while the database is away. It runs `node` because the base
image has no `curl`.

A worker is the same image without a web server. Its command writes
`/tmp/olive-worker`, and the health check passes where that file is, so that
nothing replaces a worker for not answering.

**Wiki page this feeds:** Production-Image.md
