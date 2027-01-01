# Getting Started

## Requirements

- **Node.js 24** (24.15 or later) — CI runs Node 24, and the pinned
  `@types/node` targets that major version specifically.
- **pnpm 10** — pinned via `packageManager` in `package.json`
  (`pnpm@10.30.3`).
- **Docker**, for Postgres, object storage, and a local mail catcher.

## Run it

```bash
git clone https://github.com/OWNER/olive-lms.git
cd olive-lms
pnpm install
cp .env.example .env
docker compose up -d --wait
pnpm db:migrate
pnpm db:seed
pnpm dev
```

`OWNER` is whoever hosts the copy you are cloning — your own fork, or the
account this wiki belongs to; the repository's **Code** button gives you the
exact URL. It is a placeholder rather than a real account name because a
wiki page naming one goes silently wrong the day the repository moves, and a
clone command that fails at the first step is the worst place for that to
happen.

Open http://localhost:3000 and sign in with any of the demo accounts. They all
share the password `olive-demo-password`.

| Email                  | Role                              |
| ---------------------- | --------------------------------- |
| `donna.l@olivelx.edu`  | Learner, with the most to look at |
| `carl.w@olivelx.edu`   | Learner, in one course            |
| `anisha.b@olivelx.edu` | Learner, in no courses            |
| `maya.h@olivelx.edu`   | Educator, teaching two courses    |
| `tomas.r@olivelx.edu`  | Administrator                     |

The design system lives at http://localhost:3000/design-system, and needs no
account.

`pnpm db:seed` replaces the demo with a fresh copy dated around today, so run
it again whenever the demo's week has gone by. It refuses to touch a database
that holds any other institution, and refuses a database on another machine
unless given `--allow-remote`, because the demo's administrator has a password
anyone can read here.

## Starting your own institution

Skip `pnpm db:seed`. With no accounts in the database, every page leads to
`/setup`, which names the institution, asks for its time zone and locale, and
creates its first administrator, and then closes for good.

The time zone is an IANA name, such as `Asia/Dubai`, and the locale a language
tag, such as `en-GB`. A name the server does not know is refused. The locale sets
the language and reading direction of the page; the words are in English, which is
the only [catalogue](Interface-Text) there is. Olive stores the time zone but does
not use it: every date on screen is in UTC. Running
`pnpm db:migrate` on an installation already in use puts its institution in
`UTC` and `en`.

As that administrator, add a term under **Catalog**, then create a course under
**Teaching**. A course starts as a draft: add its units and lessons under
**Content**, enroll people under **Roster**, and publish it when it is ready.
**Material** beside a lesson is where its text, video, pictures, files and
embedded pages go. A video is a link for now, to YouTube, Vimeo or a file on the
web. To have students hand work in, add an item under **Grading** and open its
assignment settings.
Only people who already have an account can be enrolled, and there is no screen
for creating accounts yet.

## Configuration

Everything is read from the environment, or from `.env`.

| Variable           | Needed        | Purpose                                                                                   |
| ------------------ | ------------- | ----------------------------------------------------------------------------------------- |
| `APP_URL`          | Always        | The address people open. Cookies are HTTPS-only when it starts `https://`                 |
| `AUTH_SECRET`      | Always        | Signs session cookies. At least 32 characters: `openssl rand -base64 32`                  |
| `DATABASE_URL`     | Always        | Postgres                                                                                  |
| `EMAIL_PROVIDER`   | No            | `smtp` (the default), `resend` or `sendgrid`                                              |
| `EMAIL_FROM`       | For email     | The address mail comes from                                                               |
| `SMTP_URL`         | For email     | The relay for `smtp`; `RESEND_API_KEY` or `SENDGRID_API_KEY` for the others               |
| `SETUP_TOKEN`      | In production | Asked for at `/setup`, so only whoever runs the server can claim it                       |
| `STORAGE_PROVIDER` | No            | `disk` (the default) or `s3`: where uploaded files go. See [Adapters](Adapters)           |
| `STORAGE_DIR`      | No            | The folder for `disk`, `./storage` unless you set it. Back it up with the database        |
| `UPLOAD_MAX_MB`    | No            | The largest file anyone can upload, 100 unless you set it                                 |
| `JOB_WORKER`       | No            | `in-process` (the default) or `separate`: what runs [background jobs](Adapters#job-queue) |
| `OLIVE_NOW`        | Never         | Holds the date still, for tests                                                           |

Email is optional: with no email variable set, Olive starts and the
administrator's Operations screen says that email is not configured. See
[Adapters](Adapters).

The `AUTH_SECRET` in `.env.example` is public, and anyone who knows the secret
can sign in as anybody. A production process refuses to start a session with
it, and that includes `pnpm build && pnpm start` on your own machine: set your
own first. Changing it signs everybody out.

The `--wait` flag on `docker compose up -d` is not optional here: without
it, the command returns as soon as the containers start, not once Postgres
has actually finished initializing, and a migration run immediately
afterward can hit a connection error on a slow first boot. `--wait` blocks
until every service's own healthcheck reports healthy.

## Request logs

The server writes one line of JSON to stdout for each request:

```text
{"requestId":"…","userId":"…","orgId":"…","method":"GET","path":"/courses","status":200,"durationMs":31}
```

`userId` and `orgId` are null when nobody is signed in, or when answering the
request never needed to ask, as with a static file. `status` is null when the
client left before there was an answer. Cookies, headers, query strings and
request bodies are not written. With `pnpm start`, a request that arrives while the
server is still starting has no line; in the
[production image](Production-Image) it has one. There is nothing to configure;
keep or ship the output with whatever runs the server. Next prints its own
messages to the same stream, so expect some lines that are not JSON.

## Background jobs

The web server does some work after it has answered, such as clearing up files
nobody used. There is nothing to start. `pnpm worker` can do that work in a
process of its own instead, once `pnpm build` has written it: see
[Adapters](Adapters#job-queue).

A job that fails writes a line of JSON to stderr, and is tried again unless
`givenUp` is true:

```text
{"jobId":"job_…","orgId":"…","kind":"sweepFiles","attempts":1,"givenUp":false}
```

The reason is in the `last_error` column of the `jobs` table.

## What Docker gives you

| Service  | Port        | Purpose                              |
| -------- | ----------- | ------------------------------------ |
| postgres | 5433        | Application database                 |
| s3       | 9000        | S3-compatible object storage         |
| mailpit  | 1025 / 8025 | Catches outgoing mail; inbox on 8025 |

Local development defaults to `EMAIL_PROVIDER=smtp` pointed at mailpit
(already set in `.env.example`), so nothing sent through the email adapter
ever leaves your machine.

## Checks

```bash
pnpm check                                   # types, lint, formatting and unit tests, all at once
pnpm test:e2e                                # Playwright, against a real production build
```

`pnpm test:e2e` is noticeably slower than the unit suite because it builds
and boots a production build of the application first — that is the point,
since it is the only suite that exercises the app the way a self-hoster
would actually run it. It runs on port 3100 against a database of its own,
`olive_e2e`, which it creates and fills on the same Postgres server, so it
neither needs nor disturbs your development data. The setup screen is tested on
a second server, on port 4100, whose database `olive_e2e_empty` has no accounts.

To run the suite from two checkouts at once, give one of them another port, as
in `E2E_PORT=3200 pnpm test:e2e`. It gets its own databases too, and its second
server is again 1000 ports higher.

## Starting from nothing

To prove your environment reproduces a clean install:

```bash
docker compose down -v && docker compose up -d --wait && pnpm db:migrate && pnpm db:seed
```

This removes the Postgres data volume along with the containers, then
rebuilds an empty database from the migrations already committed under
`src/db/migrations/` — the expected way to reset a local environment, not
a way to lose anything that matters. Leave off `pnpm db:seed` to begin at
`/setup` instead.
