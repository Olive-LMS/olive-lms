# Architecture Overview

Olive is a single Next.js application backed by PostgreSQL — deliberately
one deployable unit rather than a separate API service and frontend, so
self-hosting is one container plus a database. See
[docs/adr/0001-single-nextjs-application.md](https://github.com/fsader/olive-lms/blob/main/docs/adr/0001-single-nextjs-application.md)
for why.

## The decided shape

Reads happen in React Server Components, mutations through Server
Actions, both reaching Postgres through Drizzle ORM. Every external
service — email today, identity, storage, video, and search as they are
built — is reached through an adapter interface in
`src/server/adapters/`, never a vendor SDK imported directly into
application code.

```
Browser
  │
  ├─ React Server Components ── reads ──┐
  ├─ Server Actions ──────────── writes ┤
  │                                     ▼
  │                              Drizzle ORM
  │                                     ▼
  │                               PostgreSQL
  │
  └─ external services ── src/server/adapters
       ── email (implemented) · identity · storage · video · search (declared)
```

## Where things live today

| Path | Holds |
|---|---|
| `src/app/` | Routes (Next.js App Router) — currently the homepage and `/design-system`; more are added as features are built |
| `src/components/ui/` | shadcn/ui primitives, Olive-themed: `Button`, `Badge`, `Card` |
| `src/components/olive/` | Composites with no shadcn equivalent: the icon wrapper, the two brand illustrations, the theme toggle |
| `src/server/adapters/` | External service interfaces; email is the one with real implementations |
| `src/db/schema/` | Drizzle schema, one file per bounded area — `organizations` today |
| `src/lib/` | Cross-cutting utilities: environment validation (`env.ts`), the `cn()` class-merge helper |

## Tenancy

Olive ships single-institution: one deployment serves one organization.
`organizations` is the tenant root; a normal deployment holds exactly one
row in it (there is no seed script yet, so creating that row is a manual
step today). Every tenant-scoped table added from here on carries an
`org_id` column referencing it, from that table's first migration rather
than retrofitted later. See
[docs/adr/0004-org-id-from-first-migration.md](https://github.com/fsader/olive-lms/blob/main/docs/adr/0004-org-id-from-first-migration.md)
for why.

## Continuous integration

Every push and pull request runs `typecheck`, `lint`, the unit suite, a
database migration against a real Postgres service container, and a
Playwright suite that builds a production build and scans
`/design-system` for accessibility violations with
`@axe-core/playwright`, in both light and dark mode — a real gate, not a
report. See `.github/workflows/ci.yml`.
