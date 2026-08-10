# Getting Started

## Requirements

- **Node.js 20** — CI runs Node 20, and the pinned `@types/node` targets
  that major version specifically.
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
pnpm dev
```

`OWNER` is whoever hosts the copy you are cloning — your own fork, or the
account this wiki belongs to; the repository's **Code** button gives you the
exact URL. It is a placeholder rather than a real account name because a
wiki page naming one goes silently wrong the day the repository moves, and a
clone command that fails at the first step is the worst place for that to
happen.

Open http://localhost:3000. The design system lives at
http://localhost:3000/design-system.

The `--wait` flag on `docker compose up -d` is not optional here: without
it, the command returns as soon as the containers start, not once Postgres
has actually finished initializing, and a migration run immediately
afterward can hit a connection error on a slow first boot. `--wait` blocks
until every service's own healthcheck reports healthy.

## What Docker gives you

| Service  | Port        | Purpose                                       |
| -------- | ----------- | --------------------------------------------- |
| postgres | 5432        | Application database                          |
| minio    | 9000 / 9001 | S3-compatible object storage; console on 9001 |
| mailpit  | 1025 / 8025 | Catches outgoing mail; inbox on 8025          |

Local development defaults to `EMAIL_PROVIDER=smtp` pointed at mailpit
(already set in `.env.example`), so nothing sent through the email adapter
ever leaves your machine.

## Checks

```bash
pnpm typecheck && pnpm lint && pnpm format && pnpm test   # unit; format is a check, not a rewrite
pnpm test:e2e                                # Playwright, against a real production build
```

`pnpm test:e2e` is noticeably slower than the unit suite because it builds
and boots a production build of the application first — that is the point,
since it is the only suite that exercises the app the way a self-hoster
would actually run it, including an accessibility scan of `/design-system`
in both light and dark mode.

## Starting from nothing

To prove your environment reproduces a clean install:

```bash
docker compose down -v && docker compose up -d --wait && pnpm db:migrate
```

This removes the Postgres data volume along with the containers, then
rebuilds an empty database from the migrations already committed under
`src/db/migrations/` — the expected way to reset a local environment, not
a way to lose anything that matters.
