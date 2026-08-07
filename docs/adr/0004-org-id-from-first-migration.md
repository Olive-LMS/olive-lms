# 4. Carry org_id from the first migration

Status: Accepted

## Context

Olive ships single-institution: one deployment serves one school.
Multi-tenancy is explicitly out of scope. A clean single-tenant schema
would be simpler to read and easier for contributors to onboard to.

## Decision

`organizations` is the tenant root, created in the first migration. Every
tenant-scoped table added from here on carries an `org_id` column
referencing `organizations(id)`, starting with the next table added rather
than retrofitted once other tables, indexes, and queries already exist.
`organizations` itself carries no such column — it is the root, not a
tenant-scoped table. No multi-tenant UI, routing, or isolation is built; a
normal deployment holds exactly one row in `organizations`.

## Consequences

Multi-institution or hosted deployment stays available as a configuration
and policy change rather than a migration touching every table, and
Postgres row-level security becomes tractable later. The cost is one
column and one index on every tenant-scoped table from here on, plus mild
noise in queries that will only ever see one organization in a normal
deployment — judged cheap against the alternative of rewriting every
query, index, and policy check once other tables already depend on their
absence.
