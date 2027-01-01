# 5. Use Better Auth for passwords and sessions

Status: Accepted

## Context

Institutions need accounts they control on servers they run, so a hosted
identity service is out. Password hashing, session tokens and cookie handling
are easy to get subtly wrong, and mistakes in them are invisible until they
are exploited. Institutions will also ask for their own single sign-on.

## Decision

Better Auth stores accounts and sessions in Olive's own Postgres tables,
through the same Drizzle schema and migrations as everything else. It is
called on the server only: its HTTP routes are not mounted, its registration
is off, and sign-in goes through Olive's server actions.

Four things stay Olive's own: roles and who may open what, whether an account is
active, creating the first administrator, and the sign-in throttle. The library applies its rate limit to
its HTTP routes and not to calls made from the server.

## Consequences

- No password or session code to maintain, and a self-hoster needs no service
  beyond Postgres.
- Sessions are rows rather than signed tokens, so signing someone out takes
  effect at once, at the cost of a lookup on every request.
- A page render cannot set a cookie, so sessions have a fixed length instead of
  extending with use.
- The library's release notes need reading before an upgrade. Its version is
  pinned exactly for that reason.
- Single sign-on can be added as another account provider without changing
  users or sessions. A flow that redirects through an identity provider needs
  a route for the way back, so part of the HTTP handler would be mounted then,
  behind the same throttle.
