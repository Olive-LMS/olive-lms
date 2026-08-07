# 1. Single Next.js application

Status: Accepted

## Context

Olive needs a web UI and a backend. The obvious alternative is a separate
API service consumed by a thin frontend, which would make a future mobile
client and third-party integrations cleaner to build against.

## Decision

Ship one Next.js application. Reads happen in React Server Components,
mutations through Server Actions, both reaching Postgres via Drizzle. A
versioned REST surface at `/api/v1` is added later, once an external
integration actually needs one, rather than built speculatively ahead of
any consumer.

## Consequences

Self-hosting is one container plus a database, which is the single biggest
factor in whether an open-source project actually gets deployed. The cost
is that a future mobile client has no API to consume until `/api/v1`
exists, and that the UI and data layers are less forcibly separated. The
mitigation is a rule for how the codebase will grow, not something already
built: once application code starts touching the database, every query and
mutation will route through `src/server/queries/` and `src/server/actions/`
rather than reaching into Drizzle from a component directly. Deciding that
now, before either directory exists, is the point — the separation is
established by convention from the first line of feature code that touches
the database, rather than retrofitted after components already query it
directly.
