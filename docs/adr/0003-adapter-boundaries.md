# 3. External services behind adapter interfaces

Status: Accepted

## Context

Olive depends on identity, email, object storage, video hosting, and
search. Wiring vendor SDKs directly into application code is faster to
write and is what most projects do.

## Decision

Every external dependency sits behind an interface in
`src/server/adapters/`, defined before any consumer exists. Implementations
are selected from validated environment configuration. One contract test
suite runs against every implementation of an interface.

## Consequences

A self-hoster can already point Olive at an internal SMTP relay instead of
a third-party email API with no code change — a configuration value picks
the implementation, and one contract test suite in
`src/server/adapters/email/email.test.ts` runs unchanged against all three
current transports. The same interface-first pattern is declared for
identity, object storage, video, and search in
`src/server/adapters/types.ts` ahead of any implementation, specifically so
a future feature is written against the interface from day one and cannot
quietly import a vendor SDK because the adapter wasn't there yet when the
feature was built. Adding a provider then means passing an existing test
suite rather than inventing a new one — which is the actual acceptance bar,
not a suggestion. The cost is an indirection layer that reads as ceremony
for the four interfaces that have no implementation behind them yet.
