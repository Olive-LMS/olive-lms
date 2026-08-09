# Planner, grades & notifications — engineering notes

Written as each area lands; consolidated into the wiki once the planner,
grades and notifications work is complete.

## Notification facts: what a row is, and why `kind` carries no colour

**Audience:** Contributors building the notifications screen, or anything
else that lists, counts, or marks read a learner's due-date, lesson, grade,
and message notifications.

**Public surface:** `notifications` in `src/fixtures/notifications.ts`.
`Notification` and `NotificationKind` in `src/fixtures/types.ts`.

**What a reader must understand:** A notification row is five facts and one
derived question. `id`, `userId`, `kind`, `body`, and `occurredAt` are always
facts; `href` is stored rather than assembled at read time, because only the
row's author knows what the notification is actually about — a due-date
notice and a message notice can both point at the same course for different
reasons, and nothing about `kind` alone determines the destination. `readAt`
is a nullable timestamp, not a stored `state` or `unread` flag: whether a row
is unread is `readAt === null`, computed wherever it's needed, never carried
as a second field that could disagree with the timestamp it's derived from.

`kind` is `'due' | 'lesson' | 'grade' | 'message'` and drives the row's icon
and circle colour in the eventual component — but neither the icon name nor
the colour lives on the fixture. The source design's own mock rows carry a
`color` field per notification, which is exactly the pattern this fixture
layer exists to avoid: a styling decision written into the data means two
rows of the same `kind` could disagree about their own colour, and nothing
would catch it. `kind` is the fact; the icon and colour are a lookup a
component owns, keyed on that one fact, the same way `LessonCard` already
keys its colour off `Lesson.kind` rather than storing one per row.

`notifications` holds seven rows: six for `usr_donna` (two unread, four
read, so neither the empty-inbox state nor an all-read or all-unread count
is the only state this data can produce) and one for `usr_anisha`. The
foreign row is deliberately unread, not read: an unread *count* built from
every row regardless of owner and a *list* built the same way are two
different mistakes, and a read foreign row could only ever have caught the
second — a count query that forgot to filter by user would still land on
the right number by accident if the only foreign row it swept in were
already read. `src/fixtures/activity.ts` established this same discipline
for `activityEvents` first; `notifications` follows it rather than
reinventing it.

One row's `href` is a literal string — `/grades?course=crs_psy101` — rather
than a call through a route helper. `src/lib/routes.ts` exports exactly
`courseHref(courseId)` and `lessonHref(courseId, unitId, lessonId)`; there is
no `gradesHref`, because the grades screen's own route is built later in
this workstream. Every other row's `href` goes through `courseHref` or
`lessonHref` as normal.

**Why it is this way:** Storing `readAt` as a nullable fact rather than
alongside a derived `unread`/`read` label keeps read state self-evident from
one field: a row can never claim to be both read (`readAt` set) and unread
(a separate flag) at once, because there is no separate flag to disagree.
`src/fixtures/fixtures.test.ts`'s banned-key scanner enforces this
structurally — `state` is on its banned list — rather than relying on a
convention nobody re-checks. This was confirmed by mutation: temporarily
adding `state: 'unread'` to the first notification and running
`pnpm vitest run src/fixtures/fixtures.test.ts` failed with `notifications.ts
carries derived keys: state`; removing it returned the suite to green.
Keeping `kind`'s icon and colour out of the fixture for the same reason a
`color` field was rejected here once already: a value the UI computes does
not get a second, hand-authored copy sitting beside the fact it's computed
from.

**Wiki page this feeds:** Architecture-Overview.md

## Passing floor: a fact the grading scheme owns, not a guess from band order

**Audience:** Contributors building the gradebook screen, or anything else
that needs to say whether a result passed.

**Public surface:** `passingFloor` from `src/server/derive/grade-weeks.ts`.
Consumes `GradingScheme` from `src/fixtures/types.ts`, whose `bands` now
carry `isPassing: boolean` alongside `letter` and `min`.

**What a reader must understand:** Each band in a `GradingScheme` declares
whether it passes — `isPassing` — as a fact of the band itself, the same
standing as `letter` and `min`. `passingFloor(scheme)` reads that fact
directly: it is the lowest `min` among the bands with `isPassing: true`, or
`Number.POSITIVE_INFINITY` if no band passes at all. A caller checks
`percent >= passingFloor(scheme)`; with no passing band that comparison can
never be true, so nothing is credited by accident. The function does not
look at band order to decide where "passing" starts — `bands` happens to
run high to low elsewhere in this codebase, but `passingFloor` does not rely
on that arrangement, and reversing the array does not change its answer.

**Why it is this way:** The alternative — reading off the last band in the
ordered list and calling everything above it passing — is a guess dressed
up as a computation. It happens to work for the one scheme these fixtures
define, where `F` is both the lowest band and the only failing one, but nothing
about a `GradingScheme` guarantees that shape: a scheme with separate `F` and
`F+` bands, or one whose lowest band is a `D`, would both be read wrongly by
that guess, and neither is an unusual grading policy. Making `isPassing` a
field the scheme declares removes the guess entirely. `isPassing` is
deliberately not on `fixtures.test.ts`'s banned-key list, and `passed` is:
the distinction the scanner enforces is that a band's own properties are
facts the scheme owns, while a stored `passed` would be a cached answer
about one learner's one result — exactly the kind of derived value that list
exists to keep out. Confirmed by mutation: changing `passingFloor`'s empty-set
case from `Number.POSITIVE_INFINITY` to `0` and rerunning
`grade-weeks.test.ts` failed the "is unreachable when nothing passes" case
with `expected +0 to be Infinity`; restoring the guard returned the suite to
green. `letterFor` and `computeCourseGrade` in `src/server/grading/compute.ts`
do not read `isPassing`, so the letter and percent a course resolves to are
unaffected by this addition.

**Wiki page this feeds:** Architecture-Overview.md

## Day-grid geometry: a running maximum, not the previous event, closes a group

**Audience:** Contributors building the planner's day view, or anything else
that turns a list of `CalendarEvent`s into pixel positions on an hour grid.

**Public surface:** `layoutDayEvents`, `DayWindow`, and `PositionedEvent` in
`src/server/derive/day-layout.ts`. Consumes `CalendarEvent` from
`src/fixtures/types.ts`.

**What a reader must understand:** `layoutDayEvents` turns each event's
`startsAt`/`endsAt` into a `topPx`/`heightPx` pair against a `DayWindow`, and
gives every event a `column` and a `columnCount` so overlapping events
divide the width instead of drawing on top of each other. The grid labels
`startHour..endHour` inclusive, so its time window is `[startHour, endHour +
1)` — an event ending exactly at `endHour + 1:00` is still fully inside it.

Overlap grouping is transitive: spans are sorted by start time, and a group
closes only when the next span starts at or after the *highest* end time
anything in the group has reached so far — not merely the end of the event
added just before it. A overlapping B and B overlapping C puts all three in
one group even when A and C never touch, because B's end keeps the group
open for C. Comparing each span only to the one immediately before it looks
identical for any group whose events happen to end in increasing order, but
breaks the moment a group contains a short event nested inside a longer one:
the short event's earlier end reads as the end of the group, and a later
event that still overlaps the long one gets cut loose into a group of its
own, reporting `columnCount: 1` and rendering full width across whatever it
was supposed to share a column with.

Events are clamped to the window rather than dropped — `start` and `end` are
each bounded to `[windowStart, windowEnd]` before any geometry is computed,
so an event that began before the grid or runs past it still renders, cut
off at the edge. Only an event with no overlap with the window at all
(`end < start` after clamping) is left out of the result. A zero-length or
edge-touching event (`end === start`) keeps a minimum height of `gapPx`
rather than collapsing to nothing, because a scheduled event that occupies
no visible pixels is indistinguishable from no event at all.

**Why it is this way:** Comparing each span only to the previous one in sort
order is the cheaper-looking implementation, and it is wrong only on inputs
shaped a particular way: a group that contains a short event nested inside a
longer one. A test built from events with strictly increasing end times
cannot tell the two implementations apart — the previous event's end and the
group's running maximum are the same number at every step, so the
comparison happens to agree either way. `day-layout.test.ts`'s
transitive-grouping case is deliberately shaped `a: 09:00-12:00, b:
09:30-10:00, c: 10:30-11:00` to avoid that trap: `b` ends well before `a`
does, so a group that only remembers the previous event's end would close
after `b` and never see that `c` still falls inside `a`. Confirmed by
mutation: replacing the running-maximum comparison with a comparison against
only the previously grouped span fails exactly that case —
`byId(laid, 'c').column` comes back `0` (its own new group) instead of `1`
(reusing `b`'s column inside `a`'s group), and `columnCount` splits 1/2
instead of agreeing at 2 across all three. Restoring the running-maximum
comparison returns the suite to green. Clamping's necessity was confirmed
the same way: removing the lower clamp turns a clamped `topPx` of `5` into
`-75` and reintroduces an event that should have
been dropped as entirely outside the window back into the result.

**Wiki page this feeds:** Architecture-Overview.md
