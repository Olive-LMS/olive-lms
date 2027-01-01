# Database and sign-in — engineering notes

## Queries over Postgres

**Audience:** Contributors writing or changing a query.

**Public surface:** `getDb()` and the `Database` type from `src/db/client.ts`;
the tables in `src/db/schema/`; `instant`, `id` and `orgId` from
`src/db/columns.ts`; `loadDemoDatabase`, `migrateDatabase` and `emptyDatabase`
from `src/test/db.ts`.

**What a reader must understand:** A query selects facts and hands them to the
pure functions in `src/server/derive/` and `src/server/grading/`. It gates on
enrollment, filters by user in SQL, and orders every list down to a unique
column. A test points the application at the in-process database with
`vi.mock('@/db/client', () => import('@/test/db'))` and fills it with
`beforeAll(loadDemoDatabase)`. A file that needs rows the demo does not have
mocks the fixture module they belong in, and those rows then have to satisfy
the same foreign keys as any others.

**Why it is this way:** Whether a query is right is mostly a question about its
SQL, and a stand-in for the database cannot answer it. PGlite is Postgres
itself, so an ordering, a join or a constraint behaves in a test as it does in
a deployment, and it starts in about a second with nothing installed.

`instant` exists because Postgres renders a timestamp in the zone its
connection is set to. Instants are compared and sorted as text, which only works
while every one of them is written in UTC and to the millisecond.

**Wiki page this feeds:** Architecture-Overview.md

## Keeping institutions apart

**Audience:** Contributors adding a query, an action, a page or a table.

**Public surface:** `src/server/isolation.test.ts`, which says how to do each
operation; `crossings`, `openInstitutions` and the `Case` type from
`src/test/isolation.ts`; `findOperations` from `src/test/operations.ts`; the
rows in `src/test/two-institutions.ts`.

**What a reader must understand:** Here an operation is anything that reaches
the database: an exported function under `src/server/`, a page, a layout or a
route handler, and not only what is in `src/server/operations/`. Each is done in
a database where Larch College is alone and in one it shares with Birch and
Willow Institute. Any difference between the two is a failure: in the answer, in
a row that any statement returned, or in what is left behind. An id of Larch's
in `sends` is also replaced by each of the other institution's of the same kind,
one at a time, and then all together.

A new operation goes in `PAGES`, `ACTIONS` or `FUNCTIONS` in the test file. Use
`sends` for whatever comes from a request and `given` for what the caller has
already checked. The ordinary use of an operation has to succeed, and an action
has to change something, or the entry is refused as proving nothing.

A lookup by an id from a request puts the institution or the course in the same
`where`. Finding the row first and checking whose it is afterwards fails, even
if the answer is a refusal.

**Gotchas:** An entry proves only the path its input takes, so choose input
that gets past the early refusals and reaches as many statements as it can.

Everything runs in a transaction that is rolled back, on a clock
and random values that stand still, so a new row is the same row in both
databases. `given` moves the proof to the callers, so read what calls the
function before using it. Discovery follows names through imports, and stops
with an error at an export it cannot follow or an exported object that holds
queries.

**Why it is this way:** An installation holds one institution, so nothing on
screen would ever show a query that forgot whose rows it wanted. Looking for
foreign names in an answer misses a count that is too high and a refusal that
gives away what exists; comparing with a world where the other institution was
never there misses neither. The institutions differ in shape, and the foreign
rows sort on both sides of Larch's, because two mirror images would let a
swapped id or a query for the first row look right.

**Wiki page this feeds:** Architecture-Overview.md

## The demo institution

**Audience:** Contributors, and anyone evaluating Olive.

**Public surface:** `pnpm db:seed` (`src/db/seed.ts`); `loadDemo`, `clearDemo`
and `demoShift` from `src/db/demo.ts`.

**What a reader must understand:** The rows come from `src/fixtures/`, which
are written around one Wednesday. `demoShift` moves every date by the same
whole number of weeks, so weekdays and times of day survive and the demo is
always in the seventh week of its term.

**Gotchas:** Every demo account shares one public password. The command
refuses a database on another host, and refuses one where any other
institution exists. The demo is recognised by the slug `demo:olive`, whose
colon `slugify` can never produce, so an institution named "Demo Olive" is not
mistaken for it and deleted.

**Why it is this way:** One set of rows serves the demo and the tests, so what
a contributor sees on screen is what the tests pin. Shifting dates at load
time, rather than writing them relative to today, leaves the fixtures as plain
readable facts.

**Wiki page this feeds:** Getting-Started.md

## Signing in

**Audience:** Contributors adding a page or a server action.

**Public surface:** `requireUser`, `requireRole` and `getCurrentUser` from
`src/server/auth/current-user.ts`; `signIn`, `signOut` and `setUp` from
`src/server/auth/actions.ts`; `ROLES`, `workspacesFor` and `homeFor` from
`src/lib/roles.ts`.

**What a reader must understand:** Every page and every server action begins
with `requireUser()` or `requireRole(…)`. `src/app/access.test.ts` reads the
source of each page to check that it does. The lookup is cached for the
request, so asking in the layout and again in the page costs one query.

Email addresses are stored in lower case, and the database refuses one that is
not. Sign-in lowers what was typed before looking it up, so an address stored
with capitals would belong to an account nobody could open.

A refused sign-in says the same thing whether the address was unknown, the
password was wrong or the account is not active. All three are throttled alike,
so no answer reveals who has an account.

**Why it is this way:** `docs/adr/0005-better-auth-for-sign-in.md` covers the
library. The throttle is a table rather than a counter in memory so that it
holds across restarts and more than one server. It counts by address and not
by network address, because Olive cannot know which proxy headers to trust,
and a header a client can write makes a limit that a client can avoid.

**Wiki page this feeds:** Architecture-Overview.md

## Account status and last seen

**Audience:** Contributors changing sign-in, or adding a screen that manages
people.

**Public surface:** `ACCOUNT_STATUSES`, `AccountStatus` and `maySignIn` from
`src/lib/account-status.ts`; `deactivateAccount` and `reactivateAccount` from
`src/server/operations/accounts.ts`; `managedAccount` from
`src/server/queries/accounts.ts`; `recordSeen` and `SEEN_EVERY_MINUTES` from
`src/server/auth/last-seen.ts`.

**What a reader must understand:** `users.status` is `invited`, `active` or
`deactivated`, and only an active account may be used. `maySignIn` is that rule,
and it is asked in two places: a hook in `src/server/auth/auth.ts` before any
session is made, and `getCurrentUser()` on every request.

Two operations change a status, and both are for administrators of the same
institution:

| Operation           | From          | To            | Sessions |
| ------------------- | ------------- | ------------- | -------- |
| `deactivateAccount` | `active`      | `deactivated` | deleted  |
| `reactivateAccount` | `deactivated` | `active`      | deleted  |

Any other starting status is a `conflict`, worded in
`src/i18n/messages/en/people.json`. Nothing else the person has is
touched, so their marks, work, enrollments and password are there when the
account is reactivated. They sign in again, because no session survives.

`users.last_seen_at` is moved by `getCurrentUser()`, with the request's `now`, at
most once in `SEEN_EVERY_MINUTES`. It can therefore be that far behind. The
session check has already read the old value, so a request inside the interval
sends no statement.

**Gotchas:** An administrator cannot deactivate their own account, and
`deactivateAccount` checks again inside its transaction that the actor is still
an active one. Without the second check, two administrators deactivating each
other at the same moment would leave nobody who could undo it.

A new row in `users` is active unless it says otherwise, so an invitation has to
set `invited` itself. No screen shows or changes a status, and nothing creates
an invited account.

**Why it is this way:** Deleting the sessions ends them, and checking the status
on each request covers a sign-in that was under way at the time and finished
just after. Reactivating deletes sessions as well, so that one left behind like
that does not come back to life. The hook is on making a session rather than in
the `signIn` action, so that it also holds for a way in that is added later. It
runs after the password has been checked, and the library answers it with the
same status as a wrong password.

**Wiki page this feeds:** Architecture-Overview.md

## The first administrator

**Audience:** Self-hosters, and contributors changing setup.

**Public surface:** `/setup`; `needsSetup`, `setupGate` and
`createInstitution` from `src/server/auth/setup.ts`; `isTimeZone`,
`timeZoneNames` and `canonicalLocale` from `src/lib/locale.ts`; `SETUP_TOKEN`.

**What a reader must understand:** `/setup` works while no user exists and
never again. In production it stays shut until `SETUP_TOKEN` is set, and then
asks for it. The check that nobody has an account and the insert of the first
one hold the same database lock.

Setup also asks for the institution's time zone and locale, and refuses either
one if the server does not know it. The migration puts an institution that
already exists in `UTC` and `en`. Every day and time is worked out in that zone:
"Days and times" in `docs/notes/planner-grades-notifications.md` says how. The locale
decides how a date is written, and the language and direction of the page.

**Gotchas:** The zones suggested under the field are the runtime's own list,
which leaves out names in everyday use: it has `Asia/Calcutta` and not
`Asia/Kolkata`. `isTimeZone` asks the runtime about the name itself, so both
are accepted, and the zone is stored as it was typed. An offset such as
`+04:00` is refused, because it cannot say when the clocks change.

**Why it is this way:** A server can be found from the moment it starts, so an
open setup page would give the institution to whoever arrived first. The lock
closes the smaller version of the same race, two submissions at once.

The time zone has no default on the form. Work closes at the end of a day, and
an institution that never noticed the question would have the wrong day.

**Wiki page this feeds:** Getting-Started.md
