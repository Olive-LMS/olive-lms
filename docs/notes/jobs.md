# Background jobs — engineering notes

## Leaving work for a job

**Audience:** Contributors whose change has work to do after it is saved.

**Public surface:** `getJobQueue()` and `JobKinds` from
`src/server/adapters/jobs/index.ts`; `JobQueue`, `JobHandler` and `RunningJobs`
from `src/server/adapters/types.ts`; the handlers in `src/server/jobs/index.ts`;
`jobs` in `src/db/schema/jobs.ts`.

**What a reader must understand:** Add a job inside the transaction that saves
the change, and pass it that transaction:

```ts
await db.transaction(async (tx) => {
  // … the change …
  await getJobQueue().enqueue(tx, {
    kind: 'sweepFiles',
    actor: user,
    input: { ownerKind: 'course', courseId },
  })
})
```

A new kind takes two steps. Add its name and input to `JobKinds`, then its
handler to `HANDLERS`, which does not compile until every kind has one. The input
is kept as JSON, so send ids and text rather than dates or whole rows.

A handler is called like an operation, with `(actor, input, now)`. The actor is
the person the job was added for, with the role they have when it runs. Their
account may have been deactivated by then, and the job still runs, because they
were allowed what it follows from. A job belongs to that person's institution,
and is refused if the two do not match.
The input is only ids, so a handler looks each one up together with
`actor.orgId`, as anything else would.

**How to use it:** In a test, `await startJobs().stop(20_000)` does up to four
jobs that are due and then stops. `sweepFiles` is the job to copy.

**Gotchas:** Throwing means "try again", so a handler should return, and not
throw, when trying again cannot help.

A handler can be called twice for one job, because its process can die after the
work and before that is recorded. Put database writes in a function and return
it. That runs in the transaction that deletes the job, so they are saved once:

```ts
someKind: async (actor, input, now) => {
  const answer = await askSomebodyElse(input)
  return async (tx) => void (await tx.insert(answers).values({ … }))
}
```

The release that runs a job may be older or newer than the one that added it. A
worker leaves alone a kind it has no handler for. An input that changes shape
has to be read in both for as long as old jobs may be waiting.

**Why it is this way:** `docs/adr/0011-jobs-in-a-postgres-table.md`. Handlers get
a function to return, and not a transaction to work in, because one that waits
for another system would keep that transaction open all the while.

**Wiki page this feeds:** Adapters.md, Architecture-Overview.md

## Taking, retrying and stopping

**Audience:** Contributors changing the queue, and self-hosters looking into a
job that did not run.

**Public surface:** `createPostgresQueue`, `MAX_ATTEMPTS` and `retryDelayMs` from
`src/server/adapters/jobs/postgres.ts`; `startJobs` from
`src/server/jobs/index.ts`; `stopJobsOnSignal` from
`src/server/jobs/shutdown.ts`; `src/worker.ts`.

**What a reader must understand:** One column says when a job may be taken,
`due_at`. Taking a job moves it a minute ahead and counts an attempt, with
`FOR UPDATE SKIP LOCKED` so that two workers never take the same one. The process
running it moves it on again every twenty seconds. If the process dies, nothing
does, and the job is due again within a minute.

`attempts` also tells one taking from the next. Every later change to the row
names the attempt it belongs to, so a worker that lost a job to another can
neither finish it nor save what its handler returned.

A job that fails waits 15 seconds, then 1, 4, 16 and 64 minutes. After the sixth
attempt it gets a `failed_at` and is not taken again. Its row stays, with the
error in `last_error`, until somebody deletes it. A job that is done is deleted.

At `SIGTERM` or `SIGINT` a process takes no more jobs and waits up to eight
seconds for the ones it has. Any still running then are made due at once.

**How to use it:** To try a job again that was given up on:

```sql
update jobs set failed_at = null, attempts = 0, due_at = now() where id = 'job_…';
```

**Gotchas:** Times in this table are the database's and not `OLIVE_NOW`, which
only reaches a handler as its `now`. Each failure writes one line of JSON to
stderr with the job's id, institution, kind and attempts. The error is not in
it, because an error can quote what somebody typed.

`next start` calls `process.exit` once its last response is sent, and has no hook
to wait on. `stopJobsOnSignal` replaces `process.exit` when the signal comes, with
one that waits for the jobs.

Next bundles the instrumentation apart from the pages, so the queue object
exists twice in the web server. That is harmless, because everything it knows is
in the table.

**How it is tested:** `src/server/adapters/jobs/jobs.test.ts` runs every case on
PGlite, and again on a server when `POSTGRES_TEST_URL` names one, which the `unit`
job always does. PGlite has a single connection, so only the server can show two
workers reaching for a job at the same moment. Each run makes a database of its
own on that server and drops it.

**Why it is this way:** Looking once a second costs one small query on an index
that holds only jobs not given up on. `LISTEN` would be quicker and needs a
connection of its own, which a pooler in transaction mode cannot give.

**Wiki page this feeds:** Adapters.md, Getting-Started.md
