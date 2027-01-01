# 11. Run background jobs from a table in Postgres, inside the web process

Status: Accepted

## Context

Some work should not hold up the person who asked for it: sending mail, calling
another system, importing a long file. It has to happen after the change that
asked for it is saved, and never if that change is undone. It has to survive a
restart and a service that is down for a while.

ADR 1 makes Olive one application and a database. A queue kept in Redis, or a
second process that has to be running, would undo that for every institution,
the small ones included.

## Decision

Jobs are rows in a `jobs` table. `JobQueue` in `src/server/adapters/types.ts` is
the interface, and `src/server/adapters/jobs/postgres.ts` is behind it.

**Jobs run inside the web server.** `pnpm worker` runs them on their own, from a
file that the same build writes, and `JOB_WORKER=separate` tells the web server
to leave them to it. The alternative was to always need that second process. It
keeps slow work away from requests, and it also means that an installation where
nobody started it looks healthy and never sends a mail. An institution that
needs the separation can have it, and nobody else has to know.

**A job is added in the transaction of the change that asked for it.** The row
appears when that commits and was never there if it rolls back.

**A job's outcome is saved once.** Taking a job counts an attempt and hides it
from others for a minute, which its process keeps extending while it lives. A job
that is done is deleted only by the attempt that did it, and what the handler
returns to be written is written in that same transaction. A process that dies
leaves a job that comes round again. So a job can start twice, but its writes are
saved once. What it does elsewhere, such as sending a mail, can happen twice if
the process dies in between, which no queue can prevent.

**The queue is ours and not a library.** Two maintained ones were considered.
Both are MIT-licensed and allow Node 24:

|                                     | pg-boss 12.44                                          | Graphile Worker 0.18                    |
| ----------------------------------- | ------------------------------------------------------ | --------------------------------------- |
| Adds a job in a Drizzle transaction | Yes, with its own adapter                              | By calling its SQL function             |
| Runs on PGlite, where the tests are | Yes, with its own adapter                              | No adapter for it                       |
| Behind a pooler in transaction mode | Yes, by polling                                        | Not as it comes, since it uses `LISTEN` |
| Its tables                          | 11 and daily partitions, in a schema it creates itself | In a schema it creates itself           |
| Driver                              | `pg`, beside Olive's `postgres`                        | `pg`, beside Olive's `postgres`         |

pg-boss meets what was asked of the queue. It was not chosen because of its
tables:

- ADR 4 gives every table an institution owns an `org_id` that references the
  institution. A library's table has no such column, so a job would name its
  institution only inside its JSON, and the cross-organisation test, which reads
  Olive's schema, would not see it.
- Its schema went from version 26 in release 12.0 of November 2025 to version 49
  in release 12.44 of December 2026. Each step would run on people's databases
  without passing the check every other migration has to pass.

Most of the rest of it, such as priorities, fan-out and workflows, is something
Olive does not ask for.

## Consequences

- No service, connection pool or driver is added, and `docker-compose.yml` is as
  it was. Backing up the database backs up the jobs.
- The claiming, waiting and giving up are about two hundred lines that this
  project has to keep right. `src/server/adapters/jobs/jobs.test.ts` runs them in
  process and against a real server.
- A job is found by looking once a second, so it can start a second late.
- Slow work in the web server competes with requests. Four jobs run at once in
  each process, and moving them out is a setting.
- A separate worker needs the same settings as the web server, and the same
  folder when files are kept on disk.
- The queue needs nothing that belongs to one connection, such as `LISTEN` or a
  session's advisory lock, so a pooler in transaction mode can sit in front of it.
- The library can still be changed for another, because only the adapter knows
  how jobs are kept.
