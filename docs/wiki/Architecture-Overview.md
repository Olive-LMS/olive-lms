# Architecture Overview

Olive is a single Next.js application backed by PostgreSQL — deliberately
one deployable unit rather than a separate API service and frontend, so
self-hosting is one container plus a database. See
`docs/adr/0001-single-nextjs-application.md` in the repository for why.

Reads happen in React Server Components, mutations through Server Actions,
both reaching Postgres through Drizzle ORM. Every external service — email,
file storage and the job queue today, identity, video and search as they are built — is reached
through an adapter interface in `src/server/adapters/`, never a vendor SDK
imported directly into application code.

For the same thing as diagrams, with every part and what it may call, see the
[Architecture Map](Architecture-Map).

Most of this page is about how a screen gets its data, because that is the
part of the codebase a contributor has to understand before changing
anything a screen shows. Uploaded files are the one thing that goes through a
route handler instead: see [Files](#files).

## The read path

```
Postgres              facts: people, courses, units, lessons, progress, grades,
      │               activity
      ▼
src/server/queries/   seven view-model builders, one per screen
      │   ├─ src/server/derive/    unit state, course progress, lesson progress
      │   └─ src/server/grading/   the course percentage and its letter
      ▼
src/app/(learn)/…     React Server Components — render, and nothing else
```

Everything flows one way. A screen calls exactly one query and renders what
comes back.

**No screen reads a table and no screen calls a derivation function.** Each
of the seven learner screens asks who is signed in (`requireUser()`) and what
time it is (`requestNow()`), hands both to its query, and everything else on
the page arrives in that one return value. Presentation components go one step
further: their props are _types_ from the query modules (`DashboardLesson`,
`JourneyUnit`, `CueView`, `NoteView`).

The reason for the rule is that a computed value is then computed once. If a
screen could reach past the query layer, the same percentage would end up
derived in two places, and the two would eventually disagree without anything
failing.

`src/fixtures/` holds the demo institution: the rows `pnpm db:seed` loads, and
the rows query tests run against. The application itself imports only row
types from it.

Queries return view models, not rows. `DashboardLesson` keeps four fields of
a `Lesson` (`id`, `ordinal`, `title`, `kind`), adds the five a lesson card
actually needs (a computed `href`, the `startsAt` of its event, a derived
`progress` and `status`), and drops the three no template uses (`unitId`,
`subtitle`, `required`). Shaping
the return value for the template rather than for the table is what lets the
storage underneath change without the template noticing.

## Nothing stores what it can derive

A fixture row holds facts. It never holds a value the UI is responsible for
computing.

The concrete case: PSY101 has 20 required lessons, 14 of which this learner
has completed, so its course card reads **70%**. That number is written down
nowhere. Suppose it were — a `progress: 70` field on the course row. The
moment the learner finished one more lesson, the lesson records would say
75% and the stored field would still say 70. The screen would show 70,
because a stored value looks like ground truth, and nothing anywhere would
be failing. The disagreement is invisible precisely when it matters.

The same reasoning runs through the fixture set:

- A grade row carries the **score** (a fact) and never the **letter**
  (computed by matching that score against a scheme's bands).
- A unit carries a **release rule** — `immediate`, `afterUnit`, or
  `onDate` — and never a stored `locked` / `available` / `done` label.
  Whether a gate is open is a question the rule answers _together with_
  the learner's completions, at read time.
- A grade category with items but no matching rows in `grades` is, by
  construction, ungraded. There is no "is this graded yet" flag to go stale.
- A notification carries a **`readAt`** timestamp (a fact) and never an
  `isUnread` flag. `getNotifications` derives `isUnread` from it per row and
  `unreadCount` by counting the nulls — a header badge cannot disagree with
  the rows it is summarizing, because both read the same timestamps.

`src/fixtures/fixtures.test.ts` enforces this rather than trusting the
convention. It parses every file in `src/fixtures/` with the TypeScript
compiler and fails the build on any property named `progress`, `percent`,
`grade`, `pct`, `passed`, `dim`, `fade` or `state` — the first five being
values a computation owns, the last three being presentation state stored as
data.
It reads the real syntax tree, so a key written as `{ 'progress': … }` or
`{ ['progress']: … }` is caught the same as a plain one, and a key built at
runtime is rejected outright because it cannot be checked. `letter` is
deliberately _not_ on the list: a grading scheme's band letters are facts
the scheme owns.

The scanner can only catch what it names, so the list is scoped to derived
values the screens have actually surfaced. Add to it when you add a
computation, rather than assuming a convention will hold.

`src/server/derive/parity.test.ts` closes the other half of the gap. Every
other derivation test builds its own small inputs by hand, so none of them
would notice a fixture drifting. That one loads the real fixture data, runs
it through the real derivation functions, and pins the results to the
figures the design actually displays — 70 / 45 / 28 / 12 / 0 / 0 percent
across the six courses, the letters B+, A− and B, `null` for the three
courses with no grade categories at all, PSY101's unrounded 88.43, and the
exact `done` / `current` / `available` / `locked` sequence each course's
stepper draws. A change on either side that would alter what a learner sees
now has to break a test to land.

## The reference clock

No query and no derivation reads the system clock. Every function that needs
to know "when" takes the instant as a parameter named `now`, threaded from the
screen down. Screens get it from `requestNow()` in `src/server/clock.ts`,
which reads the clock once per request, so a page and its layout cannot
straddle midnight and disagree about the day. Setting `OLIVE_NOW` holds it
still, which is how the browser tests see fixed dates.

Sign-in is the exception, and reads the real time directly: a session or a
throttle window measured against a clock that is being held still would never
expire.

Tests pass `REFERENCE_NOW` from `src/fixtures/now.ts`:

```ts
export const REFERENCE_NOW = '2026-05-20T10:00:00.000Z'
```

That is a Wednesday inside the spring term's seventh week — which is why the
dashboard header reads `Week 7 · May 18 – 24`. The whole fixture set is dated
around it, and `pnpm db:seed` moves those dates by whole weeks so the demo's
Wednesday falls in the current week.

Date-gated content release and the dashboard's current-week window both depend on
when the code speaks from. A test pinned to "right now" passes today and fails
next month for no reason a reader can see.

## Whose day it is

What is stored is an instant, in UTC. Which day it falls on depends on where, and
the answer is always the institution's: `organizations.time_zone`. Work due on
5 March in Dubai closes at 23:59 there, the week turns at midnight there, and a
lecture is drawn at the hour it starts there, whoever is looking and wherever the
server runs.

The zone is passed the way `now` is. A page or an operation gets it from
`getInstitutionSettings(orgId)` in `src/server/queries/institution.ts` and hands it
down; everything below takes `timeZone`. `src/lib/zoned-time.ts` is the one place
an instant becomes a day or a time, or a typed day becomes an instant:

| Function                  | Answers                                                     |
| ------------------------- | ----------------------------------------------------------- |
| `dayOf(iso, timeZone)`    | the day it is there, as `2026-03-05`                        |
| `startOf(day, timeZone)`  | the instant that day begins, which is not always midnight   |
| `endOf(day, timeZone)`    | its last minute, which is when work due on it is due        |
| `movedTo(day, …)`         | the stored instant while its day is unchanged, or a new one |
| `hourOf(day, hour, zone)` | the instant a clock there reads that hour                   |

Days when the clocks change are where this goes wrong by hand: one has 23 hours,
another 25, some skip midnight, and some have two of 23:59. The conversions are
`temporal-polyfill`'s, which is the standard `Temporal` API for a Node that does
not have it yet.

`src/lib/date-safety.test.ts` reads the syntax tree of every file the application
runs and refuses the other ways of doing it: a `Date` field in the machine's zone
or in UTC, a day sliced out of an instant, a formatter with no zone, `'UTC'`
written where the institution's zone belongs. It lists the few it lets through.
The unit tests also run with the machine in two different zones, behind UTC and
ahead of it, because a library can read the machine's clock where no scan of this
code would see it.

An institution in `UTC`, which is where the migration puts one that was already
there, reads and types dates in UTC. Changing the zone moves no stored instant.

## The seven queries

| Route                                             | Query                                                     | Returns                    |
| ------------------------------------------------- | --------------------------------------------------------- | -------------------------- |
| `/dashboard`                                      | `getDashboard(userId, now, timeZone)`                     | `DashboardView`            |
| `/courses`                                        | `getCourseList(userId, now, timeZone)`                    | `CourseListView`           |
| `/courses/[course]`                               | `getCourseDetail(userId, courseId, now, timeZone)`        | `CourseDetailView \| null` |
| `/courses/[course]/units/[unit]/lessons/[lesson]` | `getLesson(userId, courseId, unitId, lessonId, now)`      | `LessonView \| null`       |
| `/planner`                                        | `getPlanner(userId, now, timeZone, { view, date, kind })` | `PlannerView`              |
| `/grades`                                         | `getGradebook(userId, courseId, now, timeZone)`           | `GradebookView \| null`    |
| `/notifications`                                  | `getNotifications(userId, now, timeZone)`                 | `NotificationsView`        |

Six properties worth knowing, though not all seven share every one of them:

- **Each filters per-learner data by the requesting user**, in its `where`
  clause. The demo rows deliberately include some belonging to other learners,
  so that a query which forgot to filter would have something real to wrongly
  return.
- **Each names an order for every list it returns**, down to a unique column.
  Postgres promises none otherwise, and two rows that tie would swap places
  between one request and the next.
- **Six of the seven gate on an enrollment row** — `getNotifications` is the
  exception, since a notification belongs to a user regardless of which
  courses they are enrolled in, and filters by `userId` alone. For the other
  six, a course that exists but that this learner has no enrollment in is
  invisible at every depth of its URL, not just at the top.
  `getDashboard`, `getCourseList`, and `getPlanner` build only from the
  courses the learner has a row for; `getCourseDetail`, `getLesson`, and
  `getGradebook`, which each resolve a course id out of the URL — a path
  segment for the first two, a `?course=` query-string parameter for the
  third, since `/grades` has no bracketed segment of its own — return
  `null` when there is none, the same answer they give an id that names
  nothing at all. A gate on the course screen alone would not be one: the
  lesson URL underneath it is guessable from ids the course screen never has
  to show, and the lesson view carries every lesson title in its unit.
  `enrolledCourses`, `isEnrolled`, and `courseStanding` in
  `src/server/queries/enrollment.ts` hold this gate and the unit-state
  resolution it depends on once, in one place, rather than each of the
  seven queries carrying its own copy — a short preamble repeated across
  that many call sites is exactly the shape of duplication that drifts out
  of sync one query at a time.
- **Each that depends on the time takes `now`** rather than reading a clock, and
  each that depends on the day takes `timeZone` too.
- **Three return `null` for an id that fails to resolve** rather than a
  partial view, and their routes call `notFound()`: `getCourseDetail` and
  `getLesson` for a dynamic path segment, `getGradebook` for the
  query-string parameter above.

`getLesson` is the one to read if you are adding a route with more than one
segment. It takes the course, unit and lesson ids and finds the lesson
by joining it to its unit and that unit to its course, requiring all three to
match, because a lesson id is unique on its own, so a signature accepting
only the lesson id would happily render a real lesson underneath whatever
course and unit a stale or hand-edited URL named. That page looks internally
consistent and is entirely wrong. It also refuses a unit whose release has
not opened, which is the only reason it needs `now` at all.

Those coherence checks are not access control, and it is worth being precise
about the difference, because a route with several segments makes them easy
to confuse. They establish that the three ids agree with one another; the
enrollment gate establishes that this learner may read them. A route that
had only the first kind would still be wrong for every learner who is not
enrolled — every id they named would be real and every check would pass.

A read state that is only painted is not accessible, and `NotificationRow`
is the concrete case: the source design carries "unread" as a wash, a ring,
and bold text, none of which reaches a screen reader, so an unread row also
opens with a visually-hidden "Unread." span, landing the fact in the row's
accessible name rather than only its colour. The ring's own alpha is 75%,
not the design's 40%: at 40% the ring measures 1.72:1 light and 2.50:1
dark against `--card`, both short of WCAG 1.4.11's 3:1 non-text floor, and
75 is the lowest whole percent that clears it in both themes.

## The write path

```
a form or button      src/components/olive/form/
      │
      ▼
a server action       src/server/learning/, teaching/, admin/
      │   1. who is asking, and is this theirs?
      │   2. is what they typed valid?
      │   3. write, inside a transaction when order or counts matter
      ▼
FormState             { error } beside the button, or { done } as a toast
```

**A change that is an operation does steps 1 to 3 without the form.** An
operation is a function in `src/server/operations/` that takes who is acting,
plain typed input and `now`, and returns a `Result`: the value it wrote, or a
refusal with a code of `not_found`, `invalid` or `conflict`. It looks up what the
input names as that person before anything else, checks the input against its own
schema, and reads no form, session or clock, so something other than a form can
call it. The server action in front of it asks who is signed in, turns fields
into input, and passes the result to `answer` in `src/server/form.ts`.
Everything a student changes works this way, and so do a course's units, lessons,
material, roster, grade categories and items, marks and assignment settings, and
the institution's terms. Adding a note is the example to copy:
`docs/adr/0009-operations-behind-server-actions.md` in the repository says why.
The actions on a course's own details do the three steps themselves.

A student marks lessons complete, keeps notes, has their place in a video
saved as they watch, and hands in assignments. The teaching screens change a course's details, outline,
lesson material, roster, grade setup and marks. The administrator's Catalog
screen keeps the terms courses belong to.

**Every action opens with its own check.** One that changes a course itself
starts with `requireTaughtCourse(courseId)`, which gives an administrator any course in
the institution and anyone else only the courses they are an instructor of. A
course that is not theirs answers as one that does not exist. An action that is
not about a course yet starts with `requireRole(…)`. One that hands the person
to an operation starts with `requireUser()`, and leaves the database to the
operation. An operation on a lesson someone is taking starts with `openLesson`, which lets
through exactly the lessons `getLesson` would show them, and handing work in
starts with `openAssignment`. One on what is in a course, from its units to its
marks, starts with `taughtCourse`, which `requireTaughtCourse` also asks, and one on
a term refuses anyone but an administrator.
`src/server/action-access.test.ts` reads the source of every action outside
sign-in and fails on one that begins any other way.

Passing that check says nothing about the _other_ ids in the form. A unit,
lesson, category or item is looked up together with the course it has to be in,
so naming your own course and somebody else's lesson changes nothing.

**A course is a draft until `published_at` is set.** A draft is on none of
its students' lists and opens for none of them, although they can already be
enrolled in it. Its instructors
can, on the learner screens too. `isOpen` in `src/server/queries/enrollment.ts`
is that rule, and every learner query that reads through an enrollment applies
it. Returning a course to draft hides it again and deletes nothing.

**Nothing a student did is deleted by editing a course.** A lesson with
progress or notes in it, and a grade item with marks or handed-in work, refuse
to be deleted.
Removing someone from the roster deletes only their enrollment; their marks and
progress are there if they come back.

**Two people can edit at once.** Outline edits hold the course's row while they
run, because a place in the order and a release rule both depend on every
sibling. A rule that would leave units waiting for each other is refused, since
`deriveUnitStates` throws on a loop and would take the course down for everyone
in it. The mark sheet sends each mark beside the one it was showing, and
refuses to save over a mark that has changed in the meantime. Lesson material
does the same with a version number on each block.

## What a lesson is made of

A lesson is an ordered list of blocks: formatted text, one video at most,
pictures, files to download, and pages embedded from other sites. `docs/adr/0006-lesson-material-as-blocks.md` in
the repository says why.

**No HTML is stored.** Formatted text is a document, checked against one schema
in `src/lib/rich-text.ts` when it is saved and turned into React elements when it
is read. What one person writes therefore cannot run as script for everyone who
reads it.

**One video per lesson.** Transcript lines, notes and a student's place are all
seconds into that video. A link to a file plays under Olive's own controls, with
captions made from the transcript; YouTube and Vimeo play under theirs. The place is saved every fifteen seconds of playback, on pause
and on leaving.

## Assignments

An assignment is a row beside a grade item, saying that students hand something
in for it: writing, a link, files, or any mix of them. The due date, the points
and the mark stay on the grade item, so there is one place where a course's
marks are decided.

**Every hand-in is kept.** Each is a new attempt and none is changed afterwards.
Late, missing and closed are worked out from the times in
`src/server/derive/hand-in.ts`, so moving a due date moves all three.

## Files

`POST /api/files` takes one file as the body of the request and writes it to
storage as it arrives. A file is sent as soon as it is chosen, and is part of
nothing until the form it was chosen in is saved. One that nothing has claimed
after a day is removed by a job that the next upload to that course leaves.

A file belongs to a course, a person or the institution. `files.owner_kind` says
which, and `files_owner_check` refuses a row that names any other owner than that
kind has: a course in `course_id`, a person in `person_id`, and for the
institution neither, because `org_id` is already there. The kind decides who may
do what:

| Belongs to      | Who may upload it                     | Who may read it, besides whoever uploaded it                              |
| --------------- | ------------------------------------- | ------------------------------------------------------------------------- |
| A course        | The people in it, and whoever runs it | Whoever runs it, and for a file in a lesson, anyone who can open that now |
| A person        | That person                           | That person, and not even an administrator                                |
| The institution | An administrator                      | Everyone signed in there, and nobody who is not                           |

`POST /api/files` is for a course. For the other two there is the `uploadFile`
operation in `src/server/operations/files.ts`. No screen uses it, and nothing
claims a file of either kind, so after a day each is removed by the job that the
next upload of its kind leaves.

`GET /api/files/<id>` checks who is asking every time. It answers a request for
one byte range with that part of the file, read from storage on its own, so a
video can be sought without downloading all of it. A handler in `src/app/api/`
starts by asking who is signed in, and `src/app/access.test.ts` fails on one that
does not.

Only pictures are ever shown from Olive's address. Everything else is
downloaded, because whoever uploaded a file chose what is in it.
`docs/adr/0007-files-pass-through-the-application.md` in the repository says why
files go through the application at all.

## Background jobs

Work that can wait until a change is saved is a row in the `jobs` table, added in
the change's own transaction. The web server looks for due jobs once a second and
runs up to four at once. `pnpm worker` does the same without answering requests.
`src/instrumentation.ts` starts the first and `src/worker.ts` is the second.

**A job is done as somebody.** It names the person it was added for and belongs to
their institution. Its handler in `src/server/jobs/index.ts` takes that person,
the input and `now`, like an operation, and the person's role is the one they
have when it runs.

**A job can start twice, and its writes are saved once.** A process can die after
the work and before that is recorded. What a handler returns to be written is
saved in the transaction that deletes the job, by the attempt that holds it. See
[Adapters](Adapters#job-queue) for retries and for stopping, and
`docs/adr/0011-jobs-in-a-postgres-table.md` in the repository for why it is built
this way.

## The database

Drizzle's schema in `src/db/schema/`, one file per area, is the source of the
migrations under `src/db/migrations/`. Change the schema, run
`pnpm db:generate`, and commit both. [Database Migrations](Database-Migrations) says
which changes would block a running installation, and how to write them so that
they do not.

| File            | Tables                                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| `organizations` | The institution                                                                                                  |
| `identity`      | `users`, and the sessions, accounts and sign-in attempts behind sign-in                                          |
| `catalog`       | `terms`, `courses`, `enrollments`                                                                                |
| `content`       | `units`, `lessons`, `lesson_blocks`, `transcript_cues`                                                           |
| `progress`      | `lesson_progress`, `notes`                                                                                       |
| `assessment`    | `grading_schemes`, `grade_categories`, `grade_items`, `grades`, `assignments`, `submissions`, `submission_files` |
| `files`         | `files`, whose bytes are in storage                                                                              |
| `activity`      | `calendar_events`, `activity_events`, `notifications`                                                            |
| `jobs`          | `jobs`, which are waiting, running or given up on                                                                |

The rule that a derived value stays derived applies here first. A database is
a reason to store _facts_ durably, not a reason to add a `progress` column.

Instants are `timestamptz` columns that read back as the ISO string
`Date.prototype.toISOString` writes (`instant` in `src/db/columns.ts`), so a
query cannot pick up a different day from the zone a connection is set to.
Primary keys are text with a prefix naming the kind of row, such as `crs_…`.

`getDb()` in `src/db/client.ts` connects on first use, so importing a module
that queries needs no environment.

**Tests run against real Postgres, in process.** `src/test/db.ts` starts
[PGlite](https://pglite.dev), applies the committed migrations, and loads the
demo rows. A query test therefore meets the same constraints and SQL a
deployment does, without a container. The job queue's tests run there too, and
again on a Postgres server in the checks on a pull request, because only a server
has several connections.

## Who is asking

Accounts belong to the institution: there is no self-registration.
[Better Auth](https://better-auth.com) holds passwords and sessions, configured
in `src/server/auth/auth.ts`; `docs/adr/0005-better-auth-for-sign-in.md` in the
repository says why. Its HTTP routes are not mounted, so the server actions in
`src/server/auth/actions.ts` are the only way in, and the throttle in front of
them cannot be gone around.

- **Sessions** last 14 days, or one day and until the browser closes when
  "Keep me signed in" is off. They are rows, so deleting one signs that
  browser out at once.
- **Sign-in is throttled** per email address: ten attempts in fifteen minutes,
  known address or not. An account that is not active is answered as an address
  nobody has. That means somebody can lock an address out for a
  while by guessing at it, which is the price of stopping the guessing.
- **The first administrator** is created at `/setup`, which works only while
  nobody has an account. In production it also asks for `SETUP_TOKEN`. It
  stores the institution's time zone and locale, and refuses one the server
  does not know.

**An account is `invited`, `active` or `deactivated`**, and only an active one
can be signed in to. An administrator's `deactivateAccount` ends the person's
sessions as it changes the status, and `getCurrentUser()` checks the status
again on every request. Marks, submissions and everything else stay, and
`reactivateAccount` lets the person sign in again with the password they had.
Both are in `src/server/operations/accounts.ts`; no screen calls them.

`users.last_seen_at` says when somebody last used Olive. `getCurrentUser()`
writes it at most once every 15 minutes for each person, so it can be that far
behind.

A person has one role, which decides the areas they can open:

| Role       | Learning | Teaching | Administration |
| ---------- | -------- | -------- | -------------- |
| `learner`  | yes      |          |                |
| `educator` | yes      | yes      |                |
| `admin`    | yes      | yes      | yes            |

What someone is in one particular course is separate, on their enrollment.

**Every page checks for itself.** Each one starts with `requireUser()` or
`requireRole(…)`, although its layout has already done the same, because
moving between two pages that share a layout renders the page alone. A check
only in the layout would be skipped. `src/app/access.test.ts` fails on a page
that leaves it out. Someone signed out is sent to `/sign-in`; someone without
the role gets the page an unknown address gets.

Server actions are reachable by anyone who can send a request, whatever page
they appear on, so an action needs the same first line. See
[the write path](#the-write-path).

A route handler asks too, and `src/app/access.test.ts` fails on one that does
not. It names two that answer anyone, `/api/health/live` and
`/api/health/ready`, because [what watches a server](Production-Image#health)
has no account.

## Request logs

`src/instrumentation.ts` starts the log in `src/server/request-log.ts` as the
server starts, and the [production image](Production-Image) starts it just
before. It writes one line of JSON for each request it sees from then on,
leaving out a [health probe](Production-Image#health) answered with 200:
a request identifier, the user and institution where `getCurrentUser()` found
them, the method, the path without its query string, the status and the
duration. Nothing else about the request is read, so a new field is a decision
about what may be written down.
[Getting Started](Getting-Started#request-logs) shows a line.

## The derivations

Small, pure, and each testable on hand-built inputs.

| Function                                                                         | Answers                                                                                                                        |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `deriveUnitStates(units, lessons, progress, now)`                                | every unit's `done` / `current` / `available` / `locked`, for one whole course at once                                         |
| `deriveCourseProgress(lessons, progress)`                                        | completed required lessons as an integer percentage                                                                            |
| `deriveLessonProgress(lesson, progress)`                                         | how far into one lesson the learner is, 0–100                                                                                  |
| `remainingSeconds(lessons, progress)`                                            | seconds of unwatched material left across a set of lessons                                                                     |
| `computeCourseGrade(categories, items, grades, scheme)`                          | `{ percent, letter }`, or `null` when nothing is graded                                                                        |
| `layoutDayEvents(events, grid)`                                                  | each event's column, height, and top offset on one day's hour grid, with overlapping events sharing width                      |
| `deriveNowLine(now, grid)`                                                       | the current-time marker's position on that same grid, or `null` when `now` falls outside it                                    |
| `groupItemsIntoWeeks(items, categories, grades, scheme, termStartsOn, timeZone)` | a course's grade items grouped into the term weeks their due dates fall in, each week carrying its own points-based percentage |
| `passingFloor(scheme)`                                                           | the lowest percentage a passing band in this scheme starts at, or `Infinity` when no band passes                               |

Seven rules inside them that are not obvious from the signatures:

**Unit state resolves per course, never per unit.** An `afterUnit` release
rule has to know whether the unit it names is complete, and that is itself
derived — and those dependencies chain. Taking a unit's state as a parameter
would let the caller and the function disagree about the same fact. A cycle
in the release rules throws immediately rather than recursing forever.

**Optional lessons never move a percentage.** `deriveCourseProgress` counts
completed required lessons against the required count only, on both sides of
the ratio, so adding optional material to a course cannot change its number.

**A completion timestamp beats a playhead position.** `deriveLessonProgress`
returns 100 for any lesson with a `completedAt`, whatever `positionSeconds`
says — a learner can mark a video done without scrubbing to its final
second. With no progress row, or a duration of zero, it returns 0 rather
than dividing by a duration that is not there, and it clamps the result to
0–100 because a recorded position can genuinely run past the end.

**A grade renormalizes against what has actually been graded.**
`computeCourseGrade` keeps only the items in a category that have a matching
row in `grades`, skips any category with none, and rescales the surviving
categories' weights against each other rather than against the full 100 the
scheme declares. Weighting against the declared total would drag every
learner down by the weight of every exam that has not happened yet: PSY101's
final exam category has an item and no grades, so the rollup renormalizes
40/20/10 against a 70-point base — which is how a learner who has not sat
the final can honestly read B+. It returns `null`, not zero, when nothing at
all is graded, and the screen renders that as an em-dash rather than a
number implying a score exists. The letter is derived from the _unrounded_
percentage, so a course sitting at 89.6 lands in the band 89.6 belongs to
rather than the one its displayed 90 would suggest.

**A day grid never renders `NaN` geometry.** `layoutDayEvents` and
`deriveNowLine` both parse dates with `Date.parse`, which returns `NaN` for
input it cannot read — and every ordering comparison against `NaN`
evaluates to `false`, so a range check alone would let unparseable input
slide through and place an event or a marker at `NaN`px. Both functions
check every date for finiteness before doing arithmetic with it, and both
return an empty result (`[]` or `null`) for a window whose own bounds do
not resolve, the same answer either gives a single malformed event. Overlap
grouping is transitive: three events where the first and third only touch
because each overlaps the middle one are one group, not two, so every event
in it reports the same column count and none renders full width over
another.

**A grade week is a grouping of items, not a stored bucket.**
`groupItemsIntoWeeks` only returns weeks that hold at least one item — a
week with none is not an empty week, it does not exist — and an ungraded
item stays pending rather than scoring zero, the same renormalization
reasoning `computeCourseGrade` applies at the course level. A week's own
percentage is a plain points-earned-over-points-possible ratio across its
graded items, not a weighted rollup: category weights answer what a course
is worth, which is a different question from what one week's items add up
to.

**Whether a result passes is a fact the scheme declares, not a guess from
band order.** Each band in a `GradingScheme` carries its own `isPassing`
flag alongside `letter` and `min`; `passingFloor(scheme)` is simply the
lowest `min` among the bands with `isPassing: true`, or `Infinity` when
none pass, so `percent >= passingFloor(scheme)` can never credit a result
by accident. The alternative — reading off the lowest band in the list and
calling everything above it passing — happens to work only when the lowest
band is also the only failing one; a scheme with separate `F`/`F+` bands,
or one whose lowest band is a `D`, would read wrongly under that guess.
`isPassing` is a fact the scheme owns, the same standing as `letter` and
`min`, and is deliberately not on `fixtures.test.ts`'s banned-key list —
unlike a stored `passed` flag on a learner's result, which would be a
cached answer about a computation and belongs on that list.

One arithmetic convention worth copying: both percentage calculations
multiply before dividing — `complete * 100 / total`, not
`complete / total * 100`. Dividing first introduces a binary floating-point
remainder that the later multiplication carries forward, and rounding does
not always absorb it. 23 of 40 is the plain case: `23 * 100 / 40` is exactly
57.5 and rounds to 58, while `23 / 40 * 100` is 57.49999999999999 and rounds
to 57. There is no way to know in advance which of a catalog's lesson counts
lands on a diverging ratio, so the safer order is used unconditionally.

## Routes: three persona groups, one shell

`src/app/` has three route groups for signed-in people — `(learn)`, `(teach)`,
`(admin)` — and each one's `layout.tsx` checks who is asking and hands the
shell its navigation:

```tsx
export default async function LearnLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()
  return (
    <AppShell nav={NAV_BY_PERSONA.learn} user={user} unread={await countUnread(user.id)}>
      {children}
    </AppShell>
  )
}
```

Route groups rather than a dynamic `/[persona]/…` segment, so each persona's
URLs stay plain — `/teaching`, not `/teach/teaching` — while all three share
one `AppShell`. A fourth group, `(auth)`, holds `/sign-in` and `/setup`, which
have no shell. `src/app/page.tsx` redirects to the area for the person's role.

`AppShell` is a **server** component that takes its navigation, the person and
their unread count as props. It looks nothing up and refuses nobody; access is
the layout's and the page's business. Keeping it a server component is also
what keeps `children` server-rendered — the rail, header, compact bottom bar,
quick-add button and toaster are the client components it composes, and it is
not one of them.

Navigation itself is plain TypeScript in
`src/components/olive/shell/nav-config.ts`, with no dependency on React,
Next.js or the DOM, so its route matching can be exercised without rendering
anything. `activeNavId(nav, pathname)` returns the id of the longest prefix
that is a genuine ancestor of `pathname` — longest, not first declared,
which is what makes `/admin/people/42` resolve to People rather than Org.
"Ancestor" means `pathname` equals the prefix or continues past it with a
`/`, so `/administration` cannot light up the `/admin` item. It expects a
bare path with no query string or hash; that is a stated precondition, not a
case it defends against, because its only real caller is Next.js's
`usePathname()`.

A nav item may list extra `matches` prefixes. Several screens — the profile
page, notifications, support, search — have no nav entry of their own, and
without an alias list those routes would leave every item unmarked instead
of falling back to the destination a user would call "where I actually am".

`mobileNav(nav)` truncates to `MOBILE_NAV_LIMIT` (5) for the compact bottom
bar, keeping declared order. The learner nav has six items, so Settings
drops there and stays reachable from the header's account menu.

## Where things live

| Path                                                  | Holds                                                                                                                                       |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/(learn)/`, `(teach)/`, `(admin)/`, `(auth)/` | Routes, one group per persona and one for signing in, each with its own layout                                                              |
| `src/app/theme.css`, `globals.css`                    | The token layer and the base stylesheet — see [Design System](Design-System)                                                                |
| `src/components/ui/`                                  | shadcn/ui primitives, Olive-themed — fifteen families                                                                                       |
| `src/components/olive/form/`                          | Labelled fields, and the form and button that run a server action and announce its answer                                                   |
| `src/components/olive/`                               | Composites with no shadcn equivalent: the shell, the screens' own components, the icon wrapper, the brand illustrations                     |
| `src/fixtures/`                                       | The demo institution, also what query tests run against. No derived values, no presentation state                                           |
| `src/server/derive/`, `src/server/grading/`           | Pure functions over rows. `grading/` is separate because it carries policy — weighting, renormalization — that is expected to keep growing  |
| `src/server/queries/`                                 | The eight view-model builders, plus the gates on access, term and assessment lookups they share, and `teaching.ts` for the teaching screens |
| `src/server/operations/`                              | Changes that take an actor, typed input and `now`, and answer with a result, for a form or any other caller                                 |
| `src/server/teaching/`, `src/server/admin/`           | The actions behind the teaching and catalog forms, which hand over to an operation or change the course after their own check               |
| `src/server/learning/`                                | The actions behind a student's forms — completion, place, notes, handed-in work — each handing over to an operation                         |
| `src/server/files/`, `src/app/api/files/`             | Taking an upload, deciding who may read it, and clearing up what nothing uses                                                               |
| `src/server/auth/`                                    | Sign-in, sessions, roles, the throttle and first-time setup                                                                                 |
| `src/server/jobs/`, `src/worker.ts`                   | What each background job does, and the process that runs them without a web server                                                          |
| `src/server/request-log.ts`                           | The one line of JSON written for each request                                                                                               |
| `src/server/health/`, `src/app/api/health/`           | Whether the server is alive, and whether it is ready to work                                                                                |
| `src/server/adapters/`                                | External service interfaces; email, file storage and the job queue have implementations                                                     |
| `src/db/`                                             | The Drizzle schema, its migrations, the client, and the demo loader                                                                         |
| `src/test/`                                           | The in-process database for tests                                                                                                           |
| `src/lib/`                                            | Cross-cutting utilities: environment validation, formatting, route helpers, the `cn()` class-merge helper                                   |

Two of those are worth calling out for a new contributor.

`src/lib/routes.ts` is eight functions and the two health addresses, and exists
so a URL is written once rather than assembled by hand at each call site. Every course, lesson,
gradebook, planner and course-editing link in the app goes through `courseHref`,
`lessonHref`, `assignmentHref`, `gradesHref`, `plannerHref`, `teachingHref`,
`studentWorkHref` or `materialHref`; a hand-written template string at even one
call site could drift without any test noticing until a link broke in a browser.
The ones that carry a query string are the ones with most
to get wrong: `plannerHref` always writes `view`, `date` and `kind` together,
so a link that changes one cannot silently drop the other two.

`src/lib/format.ts` holds every user-facing string conversion. Two of its
functions look interchangeable and are not: `formatClock` renders `0:12` for
a player's scrubber, where a ragged single digit beside a duration is
normal, and `formatCueTime` renders `00:12` for a transcript, where a column
of stacked timestamps makes the ragged edge read as a defect.

## Tenancy

Olive ships single-institution: one deployment serves one organization.
`organizations` is the tenant root; a normal deployment holds exactly one
row in it, created at `/setup`. Every table an institution owns carries an
`org_id` column referencing it. The authentication library's own tables do
not, and reach it through their user. See
`docs/adr/0004-org-id-from-first-migration.md` in the repository for why.

**Nothing one institution's people do reads, answers with or changes what is
another's.** Most queries keep to that by filtering on the user, or on a course
the user has been let into, both of which belong to one institution. A lookup
by an id that came with the request has nothing else to go by, so it names the
institution, or the course, in the same `where`.

`src/server/isolation.test.ts` holds all of the server to it. It keeps Larch
College alone in one database, and beside a second institution in another, and
does each thing in both as somebody at Larch. The answer, the rows out of every
statement and the rows left behind have to be the same, and the second
institution's rows have to be untouched. Each id a request sends is also tried
as each of the second institution's, which has to go exactly as it does for an
id that does not exist.

What it tries is found by reading the source: every exported function under
`src/server/`, and every page, layout and route handler, through which the
database can be reached. To add one of them, or a table:

- **A new function, page, layout or handler** fails the test until the test file
  says how to do it: who does it, and what the request sends. A page that takes
  nothing from its address needs no entry. A function that relies on its caller
  having checked something says so with `given`, which a page, an action or a
  handler cannot.
- **A new table** fails it until both institutions in
  `src/test/two-institutions.ts` have rows in it. The second needs at least two,
  one sorting before Larch's and one after, so that a query for the first or the
  last row meets a foreign one.

First-time setup and signing in are marked `readsAll`, because they happen
before anyone's institution is known. Only the reading is excused: what they
answer and write is compared like everything else.

## Continuous integration

Every pull request, and every push to `main`, runs the type check, the linter,
the formatting check, the unit suite with file storage tested against a real
S3 service and the job queue against a real Postgres server, and a Playwright suite that migrates a real
Postgres, loads the demo data and drives a production build. They run side by
side, and a job named `ci` passes when all of them have. A change to
documentation alone skips the build and the browser. The browser suite scans with
`@axe-core/playwright`: the design-system page in both themes, the three
persona shells at 1280 and 375 in both themes (twelve scans), the four
learner screens at the same two widths and both themes (sixteen more), and
the planner, gradebook, and notifications screens at 1280px in both themes
(twelve more: three planner views, two gradebook states, and the
notifications list), the sign-in and setup pages in both themes, and six teaching and catalog screens at both
widths and themes with every folded form open (twenty-four more), and the
assignment, hand-in and marking screens. It also covers behaviour a scan cannot see — signing in and out, taking a course from nothing to a mark in a student's gradebook, which role can open which area, the root redirect, the rail /
bottom-bar swap at the 768px breakpoint, reaching `<main>` from the skip
link by keyboard alone, choosing a theme by keyboard in each workspace and
keeping it across a reload, the absence of horizontal scroll at 375px, whether a
fixed bar is hit-testing over a control that looks reachable, and the radii
and padding in `e2e/geometry.spec.ts`, which need a real browser because
jsdom applies no stylesheet. See `.github/workflows/ci.yml`.

Note what those scans cannot see: axe's `color-contrast` rule evaluates text
only, so non-text contrast under WCAG 1.4.11 — focus indicators, control
boundaries, state indicators — passes straight through every one of them.
`src/app/theme.contrast.test.ts` exists to cover that gap; the
[Design System](Design-System) page describes exactly what it does and does
not guarantee.
