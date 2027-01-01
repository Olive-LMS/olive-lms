# Adapters

Olive reaches every external service through an interface declared once in
`src/server/adapters/types.ts`. Application code never imports a vendor
SDK directly — that boundary is what lets you run Olive against your own
infrastructure instead of a fixed set of SaaS providers.

## Email

`EmailTransport` has three implementations: `resend.ts`, `sendgrid.ts`, and `smtp.ts` under
`src/server/adapters/email/`. `createEmailTransport(getEnv())` reads
`EMAIL_PROVIDER` from your validated environment and returns the matching
one, or `null` when email is not configured.

Email is optional. Olive starts with no email variables set, and the
administrator's Operations screen says that email is not configured. To send
email, set:

```bash
EMAIL_PROVIDER=smtp          # resend | sendgrid | smtp; smtp unless set
EMAIL_FROM="Olive <no-reply@your-institution.edu>"
SMTP_URL=smtp://relay.internal:25
```

Setting any email variable requires `EMAIL_FROM` and the key matching the
provider: `SMTP_URL`, `RESEND_API_KEY` or `SENDGRID_API_KEY`. The other two
stay optional. Olive validates this at startup, so a partly configured
deployment fails immediately with the name of the missing variable, rather
than at the first send.

SMTP is a first-class transport here, not a fallback — institutions
frequently mandate an internal relay and cannot send through a
third-party service at all.

### Adding an email provider

1. Add a `provider: 'ENV_VAR_NAME'` entry to `PROVIDER_KEYS` in
   `src/server/adapters/email/providers.ts`. That one entry extends the
   `EMAIL_PROVIDER` enum, declares the new variable, and requires it when
   that provider is chosen — `src/lib/env.ts` derives all three from this
   object, so there is no second list to update.
2. Implement `create<Provider>Transport(...): EmailTransport` in its own
   file under `src/server/adapters/email/` — the vendor SDK import stays
   confined to that one file.
3. Add its case to the `switch` in `src/server/adapters/email/index.ts`.
4. Add a case to the `describe.each` suite in
   `src/server/adapters/email/email.test.ts`, with a mock fixture shaped
   like that SDK's real response envelope — not copied from another
   provider's.

A provider is correct when the existing contract test passes against it
unchanged: no new test file, no provider-specific assertion added to the
suite. That test is the acceptance bar, not a formality.

## File storage

`ObjectStorage` holds the bytes of every uploaded file: pictures and documents
in lessons, and the work students hand in. `createStorage(getEnv())` reads
`STORAGE_PROVIDER` and returns one of two implementations from
`src/server/adapters/storage/`.

```bash
STORAGE_PROVIDER=disk        # disk | s3
STORAGE_DIR=/var/lib/olive/files
```

`disk` is the default and needs nothing else. Back that folder up along with the
database: each is no use without the other. If you run Olive on more than one
server, they all have to see the same folder.

```bash
STORAGE_PROVIDER=s3
S3_BUCKET=olive
S3_REGION=us-east-1
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_ENDPOINT=https://storage.your-institution.edu   # leave out for Amazon S3
```

`s3` works with Amazon S3 and with services that speak the same protocol. The
bucket has to exist already, and should be private: nobody's browser talks to
it. Files go through Olive, which checks who is asking every time. If a proxy
sits in front of Olive, let it accept bodies as large as `UPLOAD_MAX_MB`, which
is 100 megabytes unless you change it.

To try it with the `s3` service that `docker compose` starts, make the bucket once and
use the values in `.env.example`:

```bash
docker compose exec s3 mkdir /data/olive
```

That service is [Versity's gateway](https://github.com/versity/versitygw), which
keeps each bucket as a folder.

### Adding a kind of storage

Implement `ObjectStorage` in its own file, add it to the `switch` in
`src/server/adapters/storage/index.ts` and to `STORAGE_PROVIDER` in
`src/lib/env.ts`, then add it to the list in
`src/server/adapters/storage/storage.test.ts`. That suite runs against the real
service rather than a mock, and covers uploads that stop halfway, reading part of
a file, and readers who leave before the end. If the service gives you a Node
stream, return it through `webStream` from
`src/server/adapters/storage/web-stream.ts` and not `Readable.toWeb`, which can
throw an uncaught exception when a reader leaves.

## Job queue

`JobQueue` keeps work that is done after the change that asked for it, such as
clearing up files after an upload. Jobs are rows in the `jobs` table of Olive's
own database, so there is nothing to install or to back up separately.
`docs/adr/0011-jobs-in-a-postgres-table.md` in the repository says why.

- A job is added in the same transaction as the change. It runs once that is
  saved, and never if it is not.
- A job that fails is tried again after 15 seconds, then 1, 4, 16 and 64 minutes.
  After six attempts it is given up on and stays in the table with the error.
- A job whose process dies is taken by another one, or by the same one once it is
  back, within about a minute.
- On `SIGTERM`, a process takes no more jobs and has eight seconds to finish those
  it has. Any left over can be taken by another process at once.

The web server runs jobs itself. To keep slow work away from requests, run them
in a process of their own, from the same build:

```bash
JOB_WORKER=separate pnpm start      # the web server, which leaves jobs alone
pnpm worker                         # runs jobs, and answers no requests
```

In the production image the command is `worker`: see
[Production Image](Production-Image#run-it).

Run as many of either as you need: each job is still taken by one of them. Give
the worker the same settings as the web server, and the same folder when files
are kept on disk. With `JOB_WORKER=separate` and no worker running, jobs wait.

### Adding a job

1. Add its name and input to `JobKinds` in `src/server/adapters/jobs/index.ts`.
2. Add its handler to `HANDLERS` in `src/server/jobs/index.ts`. It gets the
   person the job is for, the input and the time, as an operation does.
3. Call `getJobQueue().enqueue(tx, …)` in the transaction that saves the change.

`docs/notes/jobs.md` in the repository says what a handler may rely on.

## Declared, not yet implemented

`IdentityProvider`, `VideoHost`, and `SearchIndex` are
declared in `src/server/adapters/types.ts` alongside `EmailTransport`, with
no implementation behind any of them yet. That is deliberate: the
interface exists before any feature that would need it, so nothing gets
written against a specific vendor's client just because the adapter wasn't
there yet.
