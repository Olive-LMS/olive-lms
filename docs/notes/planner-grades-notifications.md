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
foreign row is deliberately unread, not read: an unread _count_ built from
every row regardless of owner and a _list_ built the same way are two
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

## Grade weeks: a week is a grouping of items, so an empty one isn't a week

**Audience:** Contributors building the gradebook screen, or anything else
that turns a course's grade items into the week-by-week table it displays.

**Public surface:** `groupItemsIntoWeeks`, `GradeItemView`, and
`GradeWeekView` in `src/server/derive/grade-weeks.ts`. Consumes
`GradeCategory`, `GradeItem`, `Grade`, and `GradingScheme` from
`src/fixtures/types.ts`, and `passingFloor` from the same module.

**What a reader must understand:** `groupItemsIntoWeeks` takes a course's
items, categories, grades, grading scheme, and the term's `startsOn`, and
returns one `GradeWeekView` per week that actually has an item due in it —
weeks run Monday-to-Sunday from the term start, counting from 1, and a week
with nothing due does not appear at all. `weekNumberOf` reads every date
through `Date.UTC`/`getUTC*` rather than local time, the same discipline
`day-layout.ts` already applies to the planner grid: a bare due-date string
parsed at local midnight can resolve to a different calendar day depending on
where the reader's server or browser sits, and a shift of one day at a
Sunday/Monday boundary moves an item into the wrong week entirely.

An item whose `categoryId` isn't in the `categories` list it was given is
dropped, not defaulted to a placeholder category — the caller is expected to
have already filtered categories to one course, and a category filtered out
by course has to take its items with it, or one course's gradebook grows
another course's rows.

Each item's `percent` is derived from `(grade.points * 100) /
item.pointsPossible`, never read off a stored field — there is no stored
percentage on `GradeItem` or `Grade` to begin with, so the field is derived
or it doesn't exist. An item
with no row in `grades` gets `points: null`, `percent: null`, and
`isPassing: null` rather than a zero; a week's own `percent` and `isPassing`
follow the same rule at the week level, applying the reasoning
`computeCourseGrade` already applies to categories (see its doc comment in
`src/server/grading/compute.ts`) one level down, to weeks instead of
categories. A week's `percent` is a straight points ratio — earned over
possible, summed across that week's graded items only — not a
category-weighted rollup: weights answer "what is this course worth", which
is `computeCourseGrade`'s question, and a week spans categories rather than
belonging to one.

**Why it is this way:** The alternative to dropping ungraded items to
`null` is the same one `computeCourseGrade` already rejected for categories:
scoring an unsat item as zero. Confirmed by mutation: changing
`points: grade ? grade.points : null` to `: 0` and running
`pnpm vitest run src/server/derive/grade-weeks.test.ts` gives `3 failed | 18
passed (21)`: "leaves an ungraded item pending rather than scoring it zero"
and "leaves a week of only ungraded items pending too" as expected, plus
"sums possible points over only its graded items, not every item due that
week" (documented further down): once an ungraded item's `points` reads `0`
instead of `null`, the week-level `graded` filter — `i.points !== null` — can
no longer tell it apart from a real zero-point grade, so it gets folded into
both the earned and possible totals instead of excluded from them, and a
week meant to read 50% reads 25% instead.

Sorting the grouped weeks by number rather than relying on `Map` insertion
order is also load-bearing, not defensive habit: PSY101's own item list is
not already week-ordered (`assignment_1`, `assignment_2`, `quiz_1`,
`participation_1`, `final_1` land in weeks 3, 5, 4, 6, 11 — quizzes and
assignments interleave), so even the un-reversed fixture only comes back
`[3, 4, 5, 6, 11]` because of the explicit sort. Confirmed by mutation:
replacing `.sort(([a], [b]) => a - b)` with the argument-less `.sort()` gives
`3 failed | 18 passed (21)`: "numbers weeks from the term start, Monday to
Sunday" and "orders weeks by number, whatever order the items arrive in" as
before, plus "groups an item by its due date, not the date it was graded"
(documented further down), which reuses the same un-reversed, not-week-ordered
fixture call. `.sort()` compares weeks as strings, so week 11 sorts before
week 3 in all three.

Mutation testing surfaced, and hand-built tests now pin, how a week's
`percent` is actually assembled from its items rather than merely stated to
be. `groupItemsIntoWeeks` takes plain arrays, so every case below is built
by hand rather than added to the fixtures — adding a multi-item PSY101 week
to `assessment.ts` would change what every other gradebook test sees for the
sake of one assertion here, and none of these cases exist naturally in the
fixture set at all: no PSY101 week holds more than one graded item, so a
recomputed-from-aggregate answer and several plausible per-item shortcuts
all agree there.

**The formula itself** is a points-weighted ratio, not a mean of item
percentages — the two agree on any single-item week. "Sums points across a
week's items — even across categories — rather than averaging their
percentages" gives a 10-point item scored 9 and a 100-point item scored 20
in the same week — 29/110 ≈ 26.36% points-based against 55% as a mean of the
two item percentages, far enough apart that no rounding question arises.
Confirmed by mutation: replacing the points-ratio percent with
`graded.reduce((sum, i) => sum + i.percent!, 0) / graded.length` and running
`pnpm vitest run src/server/derive/grade-weeks.test.ts` gives `1 failed | 20
passed (21)`, failing only this test (`expected 55 to be close to
26.363636363636363`). "Leaves percent null for a zero-point item rather than
dividing by zero" (documented further down) does _not_ fail alongside it,
even though its single item's `percent` is `null` and `null` would coerce to
`0` inside this mutated `reduce`: that item's `pointsPossible` is `0`, so the
week-level `possible === 0` guard returns `null` before the mutated formula
ever runs — the guard decides that test's outcome regardless of what the
guarded branch computes, so no mutation to the ratio itself can reach it. A
wrong denominator (item count instead of summed points possible) was already
being caught before either of these tests existed, and still is, more
broadly now, but the same guard shields the same test from it: replacing
`possible` with `graded.length` in the ratio (leaving the `possible === 0`
guard's own `possible` untouched) gives `4 failed | 17 passed (21)` — "scores
a week from the points of its graded items" and "fails a week that falls
under the scheme's passing floor" as before, plus "sums points…" and "sums
possible points…", each wrong in its own way once the denominator is a count
of items rather than a sum of points. "Leaves percent null for a zero-point
item…" is absent from that list for the identical reason: the guard still
sees the correctly-computed `possible` of `0` and returns `null` before the
wrong denominator is ever used.

**Which items count toward that ratio** is pinned two more ways. The two
items above also carry different categories — every other multi-item week in
this file shares one — because restricting aggregation to whichever category
the first item happens to carry would otherwise agree with the correct
answer on every one of them; confirmed by mutation, filtering `graded` to
`i.categoryName === weekItems[0]!.categoryName` gives `1 failed | 20 passed
(21)`, failing only this test.
"Sums possible points over only its graded items, not every item due that
week" needs a week with one graded and one ungraded item — every other
multi-item week here is all-graded or, for week 11, all-ungraded, and the
all-ungraded case short-circuits before the denominator is used at all. A
50/100 alone reads 50%; summing every item's `pointsPossible` into the
denominator regardless of grading, an ungraded 100-point item folded in
turns the same 50 earned points into 25%. Confirmed by mutation: replacing
`graded.reduce(…pointsPossible…)` with `weekItems.reduce(…pointsPossible…)`
gives `1 failed | 20 passed (21)`, failing only this test.

**`isPassing` is recomputed at each level, never copied between them.** A
week whose aggregate crosses the floor while one of its items doesn't needed
its own test — no single-item week and no fixture week can produce one.
"Passes a week from its aggregate percent even when one of its items does
not pass on its own" gives a 100-point item scored 100 and a 100-point item
scored 55 against this scheme's 60 floor: the aggregate is 155/200 = 77.5%,
which passes; the 55-point item does not pass on its own. Confirmed by
mutation: keeping the `percent === null` guard but computing the true branch
as `weekItems.every((i) => i.isPassing !== false)` instead of `percent >=
floor` gives `1 failed | 20 passed (21)`, failing only this test (`expected
false to be true`) — every other week the suite checks has items that agree,
where an AND-of-items and a recomputed-from-aggregate answer coincide. The
same test's second assertion, on the 55-point item's own `isPassing`, isn't a
separate gap but confirms in passing that a failing item's flag is
independently correct.

No test had ever asserted `isPassing` on a graded, _passing_ item either —
"scores a week from the points of its graded items" now does, on `week3`'s
single item, with a comment explaining why a hardcoded `true` wouldn't be
enough to satisfy that assertion on its own. Confirmed by mutation:
hardcoding an item's `isPassing` to `true` unconditionally gives `2 failed |
19 passed (21)`, neither failure the new assertion itself (`true` is what a
correct implementation gives there too) — "leaves an ungraded item pending
rather than scoring it zero" (`expected true to be null`) and "passes a week
from its aggregate percent even when one of its items does not pass on its
own," on the 55-point item's own `isPassing` (`expected true to be false`).

Neither `isPassing` comparison had ever been tested at the one value where
`>=` and `>` disagree, either — every score elsewhere in this file sits far
from 60, this scheme's own floor. "Passes an item and its week exactly at
the scheme's floor, not only above it" scores a single 100-point item
exactly 60. Confirmed by mutation, independently at each level: flipping the
item-level `percent >= floor` to `percent > floor` gives `1 failed | 20
passed (21)`, failing only this test, on the item assertion; restoring it and
flipping the week-level comparison instead gives the same `1 failed | 20
passed (21)`, failing only this test again, on the week assertion.

**Three fields were never asserted as output at all.** Item-level `percent`
survived rounding, because the only non-whole-number item percentage this
file otherwise reads at the item level is `week3`'s own 95% — a whole
number. "Keeps an item's percentage exact rather than rounding it" reads
`week5`'s item instead — Assignment 2, due 4 May, 50/60 ≈ 83.33% — and
asserts it unrounded. Confirmed by mutation: wrapping the item percent
formula in `Math.round(…)` gives `1 failed | 20 passed (21)`, failing only
this test. The `pointsPossible === 0` guards, one at each level, were dead as
far as the suite was concerned, because nothing in the fixtures has
`pointsPossible: 0`. "Leaves percent null for a zero-point item rather than
dividing by zero" pins both, independently: removing the item-level guard
(`item.pointsPossible > 0`) gives `1 failed | 20 passed (21)`, failing only
this test, on the item assertion (`NaN` instead of `null`, from `0/0`);
restoring it and removing the week-level guard (`possible === 0`) instead
gives the same `1 failed | 20 passed (21)`, failing only this test again, on
the week assertion. `feedback` and `name` were never asserted either —
"derives each item's percentage from its points, not from a stored field"
now checks both on `week3`'s item. Confirmed by mutation: hardcoding
`feedback: null` gives `1 failed | 20 passed (21)`, failing only this test,
and so does swapping `name: item.name` for `name: category.name` — a
plausible copy-paste in the opposite direction from the one this test's
`categoryName` assertion already guarded against.

`gradedAt` happens to fall in the same calendar week as `dueAt` for every
grade in the fixtures, and for every hand-built week above too, so nothing
else in this file would have noticed a week grouped from the wrong field.
"Groups an item by its due date, not the date it was graded" regrades
Assignment 1 — due 20 April, week 3 — on 1 June, which falls in week 9, and
asserts it still shows up under week 3. Confirmed by mutation: grouping by
`grade?.gradedAt ?? item.dueAt` instead of `item.dueAt` gives `1 failed | 20
passed (21)`, failing only this test.

Item-level `percent` and `rangeLabel` were checked and are not at risk from
the one-item-per-week shape that motivated most of the tests above: both are
computed inside the per-item loop, before items are grouped into weeks at
all, so neither can depend on how many other items share a week. Confirmed
by mutation: dropping the item percent formula's `* 100` gives `4 failed |
17 passed (21)` — the item-level percent test directly (`0.95` instead of
`95`); "scores a week from the points of its graded items," on that test's
item-level `isPassing` assertion specifically, because `0.95` no longer
crosses the `60` floor, while the week's own `percent` and `isPassing` stay
correct at `95` and `true`, unaffected; "passes an item and its week exactly
at the scheme's floor," for the identical reason (`0.6` doesn't cross `60`
either); and "keeps an item's percentage exact rather than rounding it,"
whose `week5` assertion catches `0.833…` directly. All four failures trace
back to the one formula, not to the week aggregate leaking the bug — every
week-level `percent` and `isPassing` value in the run stays correct
throughout.

Which week a date falls in has its own guard, at the source rather than in
this file — see the next entry.

**Wiki page this feeds:** Architecture-Overview.md

## UTC-safe date arithmetic: guarding it at the source, not at one boundary

**Audience:** Contributors adding or reviewing any module that turns a
stored ISO timestamp into a calendar day, a week number, or a relative label
— today `grade-weeks.ts`, `format.ts`, and `server/queries/dashboard.ts`,
and anything added to `src/server/` or `src/lib/` after them.

**Public surface:** `src/lib/date-safety.test.ts`. Scans every non-test
`.ts` module under `src/server/` and `src/lib/` for seven local-timezone
`Date` accessors — `getFullYear`, `getMonth`, `getDate`, `getDay`,
`getHours`, `getMinutes`, `getSeconds` — and fails, naming the file and the
accessor, if it finds one. Nothing else in this codebase reads a date field through one
of these; every date field goes through the matching `getUTC*` accessor
instead, in `grade-weeks.ts`'s `weekNumberOf` and `groupItemsIntoWeeks`, in
`format.ts`'s `formatRelative`, `formatEventTime`, and `formatWeekLabel`,
and in `dashboard.ts`'s search for the Monday that opens the current week.

**What a reader must understand:** The same instant reads as a different
calendar day depending on the reader's timezone — a bare due date read
through `getMonth`/`getDate` instead of `getUTCMonth`/`getUTCDate` moves an
item into the wrong week for roughly half the world's readers, and is
invisible on a UTC-zoned CI runner and on most contributors' own machines.
A regression test built around one boundary date only catches this if
whatever machine happens to run it sits on the wrong side of UTC at the
moment it runs. This guard reads source instead, so the answer no longer
depends on where or when the suite executes.

That difference is not hypothetical for this exact pair of files. The
sandbox this guard was built in defaults to `TZ=Asia/Beirut`. Swapping
`weekNumberOf`'s `getUTC*` calls for their local equivalents and running
`pnpm vitest run src/server/derive/grade-weeks.test.ts` there gives `1
failed | 20 passed (21)`, failing "draws the week boundary at Monday 00:00
UTC, not a moment before or after it" — whose two items sit thirty minutes
either side of that boundary and land in different weeks under Beirut's
UTC+3 offset. Running the identical mutation under `TZ=UTC` instead — a
typical CI runner's zone — gives `21 passed (21)`, the boundary test
included: at zero offset, local getters and `getUTC*` getters return the
same numbers, so the mutated code computes exactly the same answer the
correct code would. The boundary test's own result is exactly as
timezone-dependent as the bug it exists to catch — which is the whole
finding. `pnpm vitest run src/lib/date-safety.test.ts` fails the same
mutation under both zones, at the source: `1 failed | 9 passed (10)`,
failing "never reads a date field through a local-timezone accessor" and
naming `src/server/derive/grade-weeks.ts: getFullYear`, `: getMonth`, and
`: getDate` — each twice, once for `start`'s three accessors and once for
`at`'s.

Correctness aside, the scanner itself has to be provably capable of finding
what it's looking for, so it doesn't pass merely because nothing is wrong.
Its own `describe('the local-accessor scanner', …)` block unit-tests the
pure `localAccessorsIn` function against inline snippets — a bare call, one
spaced before its parens, one mid-expression, one chained off a fresh `Date`
— and separately confirms what it must _not_ flag: `getUTCFullYear`, which
shares a suffix with `getFullYear` but is a distinct identifier, and a call
named inside a comment or inside a string literal rather than written as
code. It parses a real AST (the `typescript` package, the same tool
`fixtures.test.ts`'s banned-key scanner already uses) rather than matching
text, which is what makes all three safe by construction rather than by a
regex written carefully enough. A separate "has date-handling
modules to scan" test guards against the failure mode `fixtures.test.ts`'s
"has fixture files to scan" guards against for the same reason: a scan of
zero files and a scan that found nothing wrong are indistinguishable in
their output, so an empty `scannedFiles` list has to fail loudly on its own
rather than let the accessor check pass by vacuum.

**Why it is this way:** Scanning `src/server/` and `src/lib/` whole, rather
than naming only `grade-weeks.ts` and `format.ts` — today's two known
offenders' files — is what makes this guard catch a module that doesn't
exist yet. Grepping both trees for `new Date(` before writing this guard
found two more files worth checking by hand: `server/queries/dashboard.ts`
does genuine calendar-day arithmetic (`getUTCDay`, and `Date.UTC` built from
`getUTCFullYear`/`getUTCMonth`/`getUTCDate`, to find the Monday that opens
the current week) and belongs in this guard's scope for exactly the same
reason `grade-weeks.ts` does; `server/derive/unit-state.ts` and
`server/queries/course-detail.ts` only ever compare raw millisecond instants
through `Date.parse`, never extract a calendar field from either side, and
so have no local-vs-UTC question to get wrong in the first place — scanning
them costs nothing and finds nothing, which is the correct answer, not an
oversight. A new file dropped into either tree next month is scanned the
moment it lands, with no second step to remember, whichever kind of date
handling it turns out to need. Test files are excluded the same way
`theme.test.ts`'s colour-literal scan excludes `.test.tsx` files: this
guards production date arithmetic, not whatever a spec happens to construct
while asserting on it.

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
closes only when the next span starts at or after the _highest_ end time
anything in the group has reached so far — not merely the end of the event
added just before it. A overlapping B and B overlapping C puts all three in
one group even when A and C never touch, because B's end keeps the group
open for C. Comparing each span only to the one immediately before it looks
identical for any group whose events happen to end in increasing order, but
breaks the moment a group contains a short event nested inside a longer one:
the short event's earlier end reads as the end of the group, and a later
event that still overlaps the long one gets cut loose into a group of its
own, reporting `columnCount: 1` and rendering full width across whatever it
was supposed to share a column with. Sorting itself is load-bearing, not
cosmetic tidiness — every group boundary and every running-maximum
comparison assumes spans arrive start-ascending, so an unsorted list (rows
back from a query, say, in id order rather than time order) groups wrong the
same way an unsorted list of nested events does. Two spans that share a
start instant break their tie by placing the longer one first, so a
zero-length event sharing an instant with a real one doesn't wrongly claim
the column and let the real event spill into a second group of its own.

Events are clamped to the window rather than dropped — `start` and `end` are
each bounded to `[windowStart, windowEnd]` before any geometry is computed,
so an event that began before the grid or runs past it still renders, cut
off at the edge. An event with no overlap with the window at all is left out
of the result, and "no overlap" has to be decided against the _unclamped_
instants, not the clamped ones: clamping a positive-length event that
finishes exactly as the window opens, or starts exactly as it closes,
collapses it to `end === start`, and that is a touch at the edge, not an
overlap — it must be dropped the same as an event nowhere near the window.
A genuinely zero-length event authored inside the window also has
`end === start`, but it has nothing to clamp, so `rawEnd > rawStart` is what
tells the two `end === start` cases apart and only the clamped one is
dropped.

A `startsAt` or `endsAt` that cannot be parsed is dropped the same way, not
rendered with `NaN` geometry. `Date.parse` returns `NaN` for input it cannot
read, and `NaN` fails every ordering comparison — including `end < start` —
so that check cannot be trusted to catch a malformed row on its own;
`rawStart` and `rawEnd` are checked for finiteness before either is clamped.
The window's own `dayStartsAt` gets the same treatment, and it has to be
checked separately: a `NaN` `windowStart`/`windowEnd` taints `Math.max`
and `Math.min` for _every_ event's clamp regardless of how well-formed that
event's own dates are, so one malformed window would otherwise produce a
full day of `NaN`-positioned events rather than one dropped row. A window
whose arithmetic does not resolve returns no events at all — the same
answer `deriveNowLine` gives for the same input.

Height has a floor of `gapPx`, and it is not only zero-length or
edge-touching events that hit it: any event whose clamped duration would
render shorter than twice the gap is drawn at that floor instead of to
scale — under fifteen minutes, on this file's own test grid of eighty
pixels per hour with a ten-pixel gap, and scaling with whatever
`hourPx`/`gapPx` a caller passes. Two such short events stacked in the same
column can end up close enough to visually overlap by a few pixels. That
trade is deliberate: an event drawn too small to read is a worse failure
than two legible events lightly touching, so the floor wins and the
overlap is accepted rather than avoided.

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
comparison returns the suite to green.

The overlap-vs-touch distinction was a real bug, not just a coverage gap,
until it was caught by review: a "ghost" event clamped to nothing used to
survive the `end < start` check (`end === start` isn't `end < start`) and
render anyway, at whatever pixel offset its clamped instant landed on —
stealing half the width from whatever real event it happened to land next
to, or drawing a sliver below the bottom of the grid box for one clamped at
the closing edge. Confirmed by mutation: removing the `rawEnd > rawStart`
guard and rerunning the two edge-drop tests reintroduces exactly that —
an event ending exactly at the window's opening instant renders at `topPx:
5` instead of being dropped — squarely on top of whatever real event opens
the grid — and one starting exactly at the closing instant renders at
`topPx: 885` with the floor's `heightPx: 10`, so its own bottom edge lands
at 895 against an eighty-pixel, eleven-hour grid that is only 880px tall:
fifteen pixels of ghost box hanging below the grid. Restoring the guard
returns both to an empty result.
Clamping's necessity for events that only partially fall outside the window
was confirmed the same way: removing the lower clamp turns a clamped
`topPx` of `5` into `-75` and reintroduces an event that should have been
dropped as entirely outside the window back into the result.

The event-level finiteness guard is provable independently of the
touch-drop guard next to it, not just plausible by inspection: a two-event
day where one row is given `startsAt: 'not-a-date'` and a genuine `endsAt`
— malformed on only one side, so an `&&` in place of the guard's `||` would
still let it through — is dropped while the other event lays out unaffected
(`topPx: 85`, `heightPx: 70`, unchanged from a plain two-event day).
Confirmed by mutation: removing that check and rerunning lets the malformed
row back into the result, `1 failed | 25 passed` across the file, with the
well-formed event still correct and the malformed one now present in the
output instead of absent. Restoring the check returns to `26/26`.

The window-level guard needed its own proof, because the first version of
this fix stopped at the event-level one and a review caught the gap: with
only `rawStart`/`rawEnd` checked, a window built from an unparseable
`dayStartsAt` still returned every event in a call — none dropped, all of
them present with `topPx: NaN, heightPx: NaN` — because a `NaN` bound
poisons `Math.max`/`Math.min` no matter what the event's own dates say. The
regression test feeds two entirely well-formed events into a window whose
`dayStartsAt` is `'nonsense'` and asserts the array comes back empty, not
merely that nothing in it is `NaN` — a looser assertion would have passed on
the broken code too. Confirmed by mutation: removing the window-level guard
and rerunning reproduces exactly that, `expected [ { id: 'a', topPx: NaN,
… }, { id: 'b', topPx: NaN, … } ] to deeply equal []`, `1 failed | 25
passed` across the file, isolated to that one test. Restoring the guard
returns to `26/26`.

**Wiki page this feeds:** Architecture-Overview.md

## Query preamble: one enrollment gate, one course-state resolver, pulled out once seven call sites needed them

**Audience:** Contributors adding a new learner-scoped, course-scoped query —
grades, notifications, or the planner among the next ones due — or anyone
touching enrollment or unit-state resolution in the four queries that already
exist.

**Public surface:** `enrolledCourseIds`, `isEnrolled`, and `unitStatesFor` in
`src/server/queries/enrollment.ts`. Consumed by `getDashboard`
(`dashboard.ts`), `getCourseList` (`course-list.ts`), `getCourseDetail`
(`course-detail.ts`), and `getLesson` (`lesson.ts`).

**What a reader must understand:** `enrolledCourseIds(userId)` and
`isEnrolled(userId, courseId)` both read `enrollments` directly — a whole-set
question and a single-pair question over the same fact, not two different
facts. `unitStatesFor(courseId, userId, now)` is the preamble
`deriveUnitStates` always needed, plus one thing more: a course's units
sorted by ordinal, the lessons under them, every unit's derived state, and
the learner's own progress rows — the same `lessonProgress` filter every one
of its three consumers turned out to need anyway, for `deriveCourseProgress`
at two of them and for `progressByLesson`/`remainingSeconds` at the third.
Units and states are resolved for the whole course at once because an
`afterUnit` release rule has to know whether the unit it names is complete,
and that is itself derived — the same reason `deriveUnitStates` takes a whole
course rather than one unit.

The ordinal sort is unconditional — every caller gets sorted `units` back,
whether or not it asked for order — and that is deliberate rather than an
oversight. `deriveUnitStates` reaches every value in `states` through
`unitById`/`lessonsByUnit`/`progressByLesson`, three `Map`s keyed by id, and
its `afterUnit` cycle guard opens and fully unwinds within one top-level
unit's own resolution; no unit's computed state depends on where any unit —
including itself — sits in the array `unitStatesFor` hands it. So the sort
buys nothing for `states`, only for the `units` array itself, and only two
of the three callers read that array's order: `getCourseList` and
`getCourseDetail` both render it as an ordered stepper. `getLesson` does
not — it only ever reads `states[unit.id]` by id and never looks at `units`'
order, or at `units` at all, having already found its one unit by id before
`unitStatesFor` is called. Sorting unconditionally for a caller that has no
use for order is not a compromise here; it is free for that caller, which is
exactly why the function does not bother making it conditional.

That last point names a real difference `unitStatesFor` flattens. `getLesson`
used to build its unit-state input with a plain `units.filter((u) =>
u.courseId === course.id)` and no sort at all, while `getCourseList` and
`getCourseDetail` both sorted; `unitStatesFor` now sorts for all three. The
flattening is real, not merely apparent, and it is safe for the reason two
paragraphs up: `getLesson` discards the array's order entirely, so a sort it
never asked for costs it nothing.

None of the four callers changed in what they compute otherwise, only in
where the computation lives. `getDashboard` calls `enrolledCourseIds` alone,
because the dashboard has no per-course unit journey to resolve — it names
its local `Set` `enrolledCourseIds`, the same as the imported function, so
the import is aliased (`enrolledCourseIds as getEnrolledCourseIds`) rather
than the call site renamed. `getCourseList` calls `enrolledCourseIds` once
for the whole `Set`, then `unitStatesFor` once per enrolled course inside
its `.map()`, taking `units`, `lessons`, `states`, and now `progress` from
each call rather than filtering `lessonProgress` separately beforehand.
`getCourseDetail` calls `isEnrolled` once as its single-course gate — it
used to look a course up and check enrollment in the same `.find()`
predicate; now it checks `isEnrolled` first and looks the course up second,
which only changes behaviour if a real course could exist with an enrollment
row pointing at a course id absent from `courses` (`enrollments` is built
directly from `courses` in `src/fixtures/catalog.ts`, so that cannot occur)
— then calls `unitStatesFor` once, taking `progress` the same way
`getCourseList` does instead of computing its own. `getLesson` calls
`isEnrolled` the same way as its gate, then `unitStatesFor`, taking `states`
and `progress` and discarding `units`/`lessons` — both were already unused
at that call site beforehand too, since `getLesson` looks up its
one unit and its one lesson by id directly and only needed
`deriveUnitStates`'s per-unit lock answer.

Widening `unitStatesFor`'s return to include `progress` closes a duplication
that would otherwise have survived this extraction: without
that field, `getCourseList` and `getCourseDetail` would each still compute
their own `lessonProgress.filter((p) => p.userId === userId)` locally,
identical to the filter `unitStatesFor` already runs internally to build
`states` — the same shape of copy-three-lines problem the rest of this
extraction closes, sitting two lines from where it was supposedly removed.
`progress` is exactly `myProgress` as it already existed inside the
function, handed back rather than thrown away; nothing about what any
caller computes changed, only which of them own the filter.

**Why it is this way:** Seven copies — the `Set` construction in
`getDashboard`, `getCourseList`, and `getCourseDetail`; the
`deriveUnitStates` preamble in `getCourseList`, `getCourseDetail`, and
`getLesson`; and the inline `enrollments.some((e) => e.userId === userId &&
e.courseId === course.id)` written by hand in `getLesson` — is where a
repeated few-line preamble stops being a coincidence and starts being an
enrollment check that will eventually be written an eighth way and get it
wrong. This was a refactor with no behaviour change, so the four existing
query suites are the proof: `pnpm vitest run` returns `581 passed`, the
pre-existing `574` plus seven new tests in `enrollment.test.ts` — six
exercising the three functions directly, one more proving `unitStatesFor`'s
sort against a course whose units are authored out of order (described
below) — with no other test file touched.

Three mutations show what those seven tests do and do not catch on their
own, without the four call sites behind them. Confirmed by mutation:
dropping `unitStatesFor`'s `userId` filter (`lessonProgress` in place of
`lessonProgress.filter((p) => p.userId === userId)`) and running `pnpm
vitest run` gives `1 failed | 580 passed (581)` — only
`enrollment.test.ts`'s "resolves states from the named learner's progress,
not everyone's" fails, even though `progress` now also flows straight into
three query call sites. It stays isolated to that one test because
`lessonProgress` in `src/fixtures/progress.ts` holds rows for `usr_donna`
alone — no other learner has ever completed or started anything in this
fixture set — so for every call any of the four query suites makes, all of
which use `usr_donna`, the mutated "everyone's progress" and the correct
"this learner's progress" are the same array. Only `enrollment.test.ts`'s
own comparison, which deliberately calls a second, different learner
(`usr_nobody`) against the same course, can tell them apart. Restoring the
filter returns `581 passed (581)`.

`isEnrolled` dropping its own `userId` clause (`enrollments.some((e) =>
e.courseId === courseId)`) is the mirror image. Run against
`enrollment.test.ts` alone it gives `7 passed (7)` — invisible, because both
of that test's assertions use `usr_donna`, the only learner `enrollments`
has any rows for at all, so a courseId-only check answers identically to
the correct one for every input that test supplies. `pnpm vitest run` with
the same mutation in place gives `2 failed | 579 passed (581)`, catching it
two levels up instead: `course-detail.test.ts`'s "returns null for a real
course a learner is not enrolled in" (`usr_anisha` against Donna's
`crs_psy101`) and `lesson.test.ts`'s "returns null for a learner with no
enrollment in the course" (`usr_carl` against the same course) both fail,
each expecting `null` and getting a full view instead. Restoring the clause
returns both files to green. A second enrolled learner, once fixtures grow
one, would let `enrollment.test.ts` catch this on its own — today it can
only be caught by a query that actually calls a second person against a
course the fixtures only ever enrolled Donna in.

The third proves something the other six tests cannot. `crs_psy101`'s units
are already ordinal-ascending in `src/fixtures/content.ts`, so no assertion
built against it — including "orders units by ordinal and resolves a state
for each" — can ever tell a sorted `unitStatesFor` result from an unsorted
one; reordering the fixture file is not the fix, since `course-list.test.ts`'s
per-course unit-state assertions key off the current authored order and the
blast radius of moving it is real. `enrollment.test.ts` also mocks
`@/fixtures/content` for one synthetic course, `crs_sortprobe`, three units
authored C, A, B against ordinals 3, 1, 2 and merged alongside the real
fixture data via `importOriginal` rather than replacing it — proving the
sort without moving a line in the fixture file itself. Removing
`unitStatesFor`'s `.slice().sort((a, b) => a.ordinal - b.ordinal)` and
running `pnpm vitest run src/server/queries/enrollment.test.ts` gives
`1 failed | 6 passed (7)`, failing only "sorts units by ordinal even when
the source data is not, unlike the case above" with `expected [
'unit_sortprobe_c', …(2) ] to deeply equal [ 'unit_sortprobe_a', …(2) ]`.
Restoring the sort returns `7 passed (7)`.

The gate itself is load-bearing, not merely present: deleting `if
(!isEnrolled(userId, courseId)) return null` from `getCourseDetail` and
running `pnpm vitest run src/server/queries/course-detail.test.ts` gives
`1 failed | 10 passed (11)` — "returns null for a real course a learner is
not enrolled in" fails with `expected { id: 'crs_psy101', …(7) } to be
null`, Donna's own PSY101 view returned for `usr_anisha` instead. Restoring
the guard returns `11 passed (11)`.

**Wiki page this feeds:** Architecture-Overview.md

## The now-line: null outweighs the number

**Audience:** Contributors building the planner's day view, or anything else
that needs to decide whether "now" belongs on the grid currently on screen.

**Public surface:** `deriveNowLine` in `src/server/derive/day-layout.ts`.
Consumes `DayWindow`.

**What a reader must understand:** `deriveNowLine(now, grid)` returns
`{ topPx, timeLabel }` or `null`. `now` is a caller-supplied ISO timestamp,
never read from the system clock, and every field derived from it goes
through a `getUTC*` accessor — `getUTCHours`/`getUTCMinutes` for the label,
not a local-time equivalent, because a marker positioned from local time
would sit at a different height depending on where the page renders.
`windowStart` and `windowEnd` are computed the same way `layoutDayEvents`
computes them directly above — `grid.dayStartsAt` parsed once into `dayMs`,
then `dayMs + startHour * HOUR_MS` and `dayMs + (endHour + 1) * HOUR_MS` —
so the grid's calendar day and its hour range are not two separate checks;
they collapse into one pair of absolute-timestamp comparisons. `now` outside
`[windowStart, windowEnd]` returns `null`; inside it, `topPx` scales the
offset by `grid.hourPx` and `timeLabel` is `HH:MM`, zero-padded so a 09:05
marker's label reads `'09:05'`, not `'9:5'` — the padding keeps the label
column aligned with the grid's own hour labels. The interval is written with
square brackets deliberately: `nowMs` exactly equal to `windowStart` or
`windowEnd` counts as inside it, so the grid's opening and closing instants
both carry a marker. This is a deliberate difference from `layoutDayEvents`,
which drops an event clamped down to a single instant at either edge — a
marker has no duration to clamp in the first place, so there is no
touch-versus-overlap question to ask of it; the instant it names is on the
grid or it isn't, and 08:00/19:00 genuinely are. `now` or
`grid.dayStartsAt` failing to parse is treated as off the grid, not as a
marker at an unreadable position: `nowMs`, `windowStart`, and `windowEnd`
are all checked for finiteness before the range comparison runs, because
`Date.parse` returns `NaN` for input it cannot read and every comparison
against `NaN` — the range check included — evaluates to `false`.

The `null` case is the reason this function exists. The source design
hardcodes its now-marker at 12:30 in both markup and stylesheet, so it draws
a "now" line on every day a reader opens, including a week that hasn't
happened yet. Five of the nine test cases exist purely to pin the null path:
a day other than the one `grid` represents, an hour before the grid opens,
an hour after it closes, and `now` or `grid.dayStartsAt` failing to parse.
Two more pin the opposite — that the grid's exact opening and closing
instants still carry a marker rather than falling into that same null path.

**Why it is this way:** Because `windowStart`/`windowEnd` fold the viewed
day and the hour range into one number pair, there is no independent "is
this the right day" branch to test in isolation from the hour bounds —
disabling the lower-bound comparison (`nowMs < windowStart`) breaks both the
wrong-day case and the before-the-grid-opens case together, confirmed by
mutation: with that clause removed, both tests fail in the same run
(`{ topPx: -1560, timeLabel: '12:30' }` and `{ topPx: -160, timeLabel:
'06:00' }`, both expected `null`). That the day and the hour range share one
check is not a coverage gap so much as the honest shape of the arithmetic —
`dayStartsAt` is never compared on its own; it only ever appears added to an
hour offset. What is independently provable is that `dayStartsAt` itself,
not `now`'s own calendar day, has to be the anchor: replacing `dayMs`'s
source with `now`'s own date (as if the grid always represented whatever day
`now` falls on) breaks only the wrong-day test and none of the others,
because the two hour-boundary tests already keep `now` and
`grid.dayStartsAt` on the same day. The upper bound (`nowMs > windowEnd`) is
independent of both — disabling it alone breaks only the
after-the-grid-closes case. The padding is independently pinned too:
removing `padStart` turns `'09:05'` into `'9:5'`, failing only that one
assertion.

The finiteness guard is provable the same way: removing it and rerunning
the two malformed-input cases reproduces the exact failure it exists to
prevent — `deriveNowLine('not-a-date', WINDOW)` returns `{ topPx: NaN,
timeLabel: 'NaN:NaN' }` instead of `null`, and a window whose
`dayStartsAt` can't parse returns `{ topPx: NaN, timeLabel: '12:30' }` —
`2 failed | 24 passed` across the file, isolated to those two cases.
Restoring the guard returns both to `null`. Both functions in this file are
pure: `deriveNowLine` and `layoutDayEvents` take their window as a plain
argument and read the system clock nowhere, so constructing a window whose
`dayStartsAt` actually parses is the caller's responsibility, not something
either function can enforce — what they guarantee is that failing to meet
that responsibility yields nothing (`null` here, `[]` in `layoutDayEvents`)
rather than a result built from unusable arithmetic.

The inclusive boundary is provable independently of the null-path checks
above it, not merely consistent with them: changing the range check from
`<`/`>` to `<=`/`>=` fails only the two instant tests —
`deriveNowLine` at exactly `windowStart` and exactly `windowEnd` both flip
from a marker (`{ topPx: 0, timeLabel: '08:00' }` and `{ topPx: 880,
timeLabel: '19:00' }`) to `null` — while the other seven cases in the
`describe` block stay green (`2 failed | 24 passed` across the file).
Restoring `<`/`>` returns to `26/26`.

**Wiki page this feeds:** Architecture-Overview.md

## Notifications query: unread derived from a timestamp, sorted newest-first with a proof the fixtures alone can't supply

**Audience:** Contributors building the notifications screen, or anything
else that lists a learner's due-date, lesson, grade, and message
notifications.

**Public surface:** `getNotifications`, `NotificationView`, and
`NotificationsView` in `src/server/queries/notifications.ts`. Consumes
`notifications` from `src/fixtures/notifications.ts` and `formatRelative`
from `src/lib/format.ts`.

**What a reader must understand:** `getNotifications(userId, now)` filters
`notifications` to the named learner, sorts the result newest-first by
`occurredAt`, then maps each row to a `NotificationView` — `timeLabel` from
`formatRelative(n.occurredAt, now)`, and `isUnread` from `n.readAt === null`
rather than a second stored field, matching the discipline
`src/fixtures/notifications.ts`'s own comment lays out. `unreadCount` applies
that same `readAt === null` test to the already-owner-filtered rows, not a
second unfiltered pass — the fixture set's foreign row (`usr_anisha`'s,
deliberately unread rather than read) exists so a query that forgets the
owner filter corrupts both answers at once, not just the list.

Every real row in `src/fixtures/notifications.ts` is already authored
newest-first, so no assertion built only from `usr_donna`'s own rows can tell
a sorted `getNotifications` apart from one that never sorts at all — the
`.filter().slice().sort()` chain could lose its `.sort()` entirely and every
ordering assertion built from that data alone would still pass. Confirmed by
mutation: removing `.sort((a, b) => Date.parse(b.occurredAt) -
Date.parse(a.occurredAt))` and keeping the owner filter, then running `pnpm
vitest run src/server/queries/notifications.test.ts` against a version of
this file limited to "orders rows newest first" and the other five cases
built only from `usr_donna`'s rows, gives `6 passed (6)` — the ordering
assertion (`rows[0]` is the newest id, `rows.at(-1)` is the oldest) passes
whether or not the code sorts, because the fixture rows were already in that
order before the function ever touched them. `notifications.test.ts` proves
the sort a different way instead: it mocks `@/fixtures/notifications` via
`importOriginal`, merging in three rows for a learner that exists only in
that file, `usr_sortprobe`, authored middle, oldest, newest — neither
ascending nor descending — the same technique `enrollment.test.ts` uses for
`unitStatesFor`'s unit-ordinal sort with its own `crs_sortprobe`. Reordering
the real fixture file was rejected for the same reason it was rejected there:
other tests key off the current authored order, and moving it has a blast
radius past this one question. Running the same removed-`.sort()` mutation
against the full seven-case file, `usr_sortprobe` case included, gives `1
failed | 6 passed (7)` — only "sorts rows newest first even when the source
data is not, unlike the case above" fails, `expected [ 'ntf_sortprobe_mid',
…(2) ] to deeply equal [ 'ntf_sortprobe_new', …(2) ]` — while "orders rows
newest first", built from already-sorted data, stays green throughout.

The owner filter is provable the same way `unitStatesFor`'s user filter is:
removing `.filter((n) => n.userId === userId)` and rerunning gives `5 failed
| 2 passed (7)`, not the two failures a filter-only reading of the fixture
comment might suggest. "Returns only the named learner's rows" and "counts
only the named learner's unread rows" fail as expected, the foreign row now
listed and counted; "returns an empty view for a learner with nothing" fails
too, because `usr_nobody` now receives every row in the (mocked, ten-row)
fixture set instead of none, at `expected [ …(10) ] to deeply equal []` — the
six-case version limited to `usr_donna`'s rows would produce the identical
failure against the real, seven-row fixture, just with a shorter array. The
two sort-dependent ordering tests fail alongside them for a related but
separate reason: with no owner filter, the sorted `mine` array spans every
mocked learner at once, and
`usr_sortprobe`'s own oldest row (2026-05-10) is older than anything in
`usr_donna`'s six, so both `rows.at(-1)` checks land on a stranger's row
instead of Donna's own oldest one. Restoring the filter returns the file to
`7 passed (7)`.

`isUnread`'s derivation and `unreadCount` were each confirmed independently.
Swapping `n.readAt === null` for `n.readAt !== undefined` — a plausible
"unread means not yet given a value" misreading that still returns `true` for
every row here, since `readAt` is always either `null` or a timestamp, never
absent — gives `1 failed | 6 passed (7)`, isolated to "derives unread from
the absence of a read timestamp" (`expected true to be false`). Swapping
`unreadCount: mine.filter((n) => n.readAt === null).length` for
`unreadCount: mine.length` gives `1 failed | 6 passed (7)` on "counts only
the named learner's unread rows" alone (`expected 6 to be 2`).

The relative-time label was checked against two different wrong
implementations, not just the correct one. Hardcoding `timeLabel: 'Just
now'` gives `1 failed | 6 passed (7)` — the first call still reads `'Just
now'` by coincidence, but the second, against `'2026-05-21T10:00:00.000Z'`,
expects `'Yesterday'` and gets the hardcoded string instead (`expected 'Just
now' to be 'Yesterday'`). Reading a different field —
`formatRelative(n.id, now)` in place of `formatRelative(n.occurredAt, now)` —
gives the same `1 failed | 6 passed (7)`, this time because an id string
doesn't parse as a date at all: `expected 'NaN days ago' to be 'Just now'`.
Both confirm the label is genuinely wired to `occurredAt` and to the `now`
argument, not the system clock or a neighbouring field.

**Why it is this way:** The fixture comment on `src/fixtures/notifications.ts`
already explains why the foreign row is unread rather than read — a count
built from every row regardless of owner and a list built the same way are
different mistakes, and a read foreign row could only ever have caught the
second. What that comment can't cover is the fixture's incidental
newest-first authoring order, which — left unaddressed — would have let this
query's sort ship with a test suite unable to tell it apart from no sort at
all. Mocking a synthetic, deliberately out-of-order learner rather than
reordering the real fixture keeps that authoring order intact for whatever
next reads it in its current, chronological-narrative form, the same
trade-off `enrollment.test.ts` already made for `unitStatesFor`.

**Wiki page this feeds:** Architecture-Overview.md

## Planner query: a load-bearing date guard, dots that outlive the chip, and a week grid proven distinct

**Audience:** Contributors building the planner's day and week screens, or
anything else that turns a learner's enrolled courses and the current clock
into an hour grid, a now-line, and the dates a month calendar should dot.

**Public surface:** `getPlanner`, `PlannerEvent`, `PlannerWeekDay`,
`PlannerView`, and `DAY_WINDOW` in `src/server/queries/planner.ts`. Consumes
`layoutDayEvents`, `deriveNowLine`, and `DayWindow` from
`src/server/derive/day-layout.ts`; `enrolledCourseIds` from
`src/server/queries/enrollment.ts`; `formatEventTime` from `src/lib/format.ts`;
`courseHref`/`lessonHref` from `src/lib/routes.ts`; `calendarEvents` from
`src/fixtures/activity.ts`; `courses` from `src/fixtures/catalog.ts`.

**What a reader must understand:** `getPlanner(userId, now, options)` scopes
`calendarEvents` to the learner's enrolled courses once (`mine`), narrows that
to at most one kind if the caller's single-select chip asked for one
(`filtered`), and from there assembles both the day grid and the week grid on
every call regardless of which one `options.view` names — a `PlannerView`
carries `dayEvents` and `weekDays` together, and the caller picks which to
render off the `view` field rather than the query recomputing on request.
`toPlannerEvents` is the one place a raw `CalendarEvent` becomes a
`PlannerEvent`: it filters to one calendar day, hands that day to
`layoutDayEvents` for `topPx`/`heightPx`/`column`/`columnCount`, then maps
each surviving row through `KIND_LABEL`, `formatEventTime`, a
`courseId`-to-`code` lookup, and an `href` that prefers `lessonHref` when both
`unitId` and `lessonId` are set and falls back to `courseHref` otherwise —
`cal_psy101_6_extra`, the supplementary lecture with no tracked lesson page,
is what exercises that fallback in the fixtures. The result is sorted by
`topPx` then `column`, because nothing about `layoutDayEvents`' own output
order — or `calendarEvents`' authoring order, which the day's four real rows
happen to already agree with — is a promise the grid can render against
directly.

`options.date` is the only untrusted input `getPlanner` takes — a URL query
parameter — and `isCalendarDate` checks it once, before it becomes `dateIso`.
What that check guarantees is narrower than "nothing malformed gets
through": it guarantees the day named by `dateIso` is the day the heading,
the grid, and every link in the view are actually built for. A `Number.isNaN(
Date.parse(...))` check alone does not guarantee that — `Date.parse` never
throws on `'2026-02-30'` (it rolls forward to 2026-03-02, a real day that
isn't the one named) or on `'2026-05'`/`'2026'` (it fills in the missing day
or month rather than rejecting the omission), so a NaN-only guard would let
`dateIso` read one of those strings verbatim while `layoutDayEvents` and
`deriveNowLine` compute a perfectly well-formed grid for a different day
entirely — a value that names one day while the screen shows another, which
is worse than the case a NaN-only check does catch (both functions refusing
to compute at all against a window whose arithmetic doesn't resolve,
returning `[]` and `null` rather than a result built from unusable dates,
because nothing about the string parses in the first place). `isCalendarDate`
closes this by formatting the parsed instant back to a bare date and
requiring it to equal the string that arrived — only a string that already
names the day it parses to survives that round trip, and a genuine calendar
day, including a leap day, always does. `options.kind` falls back to `all`
the same way, off a fixed `FILTERABLE` list of the three kinds the design's
chip actually offers (`lecture`, `lab`, `exam` — `assignment-due` has no chip
and no row in the fixtures either); `options.view` falls back to `day`.

`eventDates` — the dates a month calendar dots — reads `mine`, not
`filtered`. A dot answers "is anything scheduled here", not "does anything
survive the currently-selected chip", and those are different questions: a
day with a lecture and nothing else would wrongly go dark the moment a reader
selected the `lab` chip if `eventDates` read the same filtered array
`dayEvents` does. `mondayOf` finds the Monday of whatever week `dateIso`
falls in by reading `getUTCDay()` and stepping back `weekday - 1` days (`6`
for a Sunday, which `getUTCDay()` reports as `0`); `weekDays` then walks
Monday through Friday from there, and `weekHeading` names that same Monday
and the Friday four days after it. Both `dayHeading` and `weekHeading` go
through `Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', … })` rather than a
`getUTC*` accessor chain — `date-safety.test.ts`'s scanner, which only
recognises the seven local `Date.prototype` accessor names, has nothing to
flag in either function, and was confirmed to pass unmodified against this
file before this entry was written.

**2026-05-20 holds four events, not three — an easy day to undercount by
one.** `cal_psy101_6_1`, the 12:30 lab `cal_psy101_6_2`, the 13:00 lecture
`cal_psy101_6_extra` that deliberately overlaps it, and `cal_psy101_6_3` all
fall on that date in `src/fixtures/activity.ts`, a count the fixture file's
own comment states directly.
`cal_psy101_6_extra` is the easiest of the four to lose count of: it carries
no `lessonId` (it is a supplementary session, not a tracked lesson page), so
a reader mentally pairing calendar rows against unit 6's three lessons lands
on three, one short of the real count. `src/server/queries/planner.test.ts`
asserts four in every place that day's count matters — the day's own event
list, the same list under an unrecognised kind filter, and that day's count
inside the week view — matching both the fixture comment and what
`getPlanner` actually returns.

**Why it is this way:** Every claim above was run against a broken
implementation and watched fail, not inferred from reading the correct one —
each mutation below was applied to `planner.ts`, run against
`planner.test.ts` alone, and reverted before the next.

_The enrollment scope._ Replacing `calendarEvents.filter((e) =>
enrolled.has(e.courseId))` with the unfiltered `calendarEvents` gives `1
failed | 18 passed (19)`, isolated to "shows nothing to someone enrolled in
nothing" — `usr_nobody` now sees every enrolled learner's schedule. Restoring
the filter returns `19 passed (19)`.

_The date guard, three ways._ Deleting `isCalendarDate` entirely — a bare
`options.date ? options.date : dateKey(now)`, accepting any truthy string —
does not merely fail an assertion. It throws: `dateIso` becomes the literal
string `'not-a-date'`, `mondayOf` builds an `Invalid Date` from it, and
`d.toISOString()` inside the week-grid loop raises `RangeError: Invalid time
value` before any test's `expect` ever runs, `4 failed | 15 passed (19)`,
taking down all four date-fallback cases at once (the crash surfaces first
on whichever runs earliest). Restoring `isCalendarDate` but narrowing it back
to the old `!Number.isNaN(Date.parse(...))` check — no round trip — gives `3
failed | 16 passed (19)`, isolated to exactly the three cases a NaN-only
check cannot catch: `'2026-02-30'` (rolls forward to 2026-03-02 rather than
failing to parse), `'2026-05'` (fills in day `01`), and `'2026'` (fills in
month and day). "Falls back to today when the date will not parse" — whose
own input, `'not-a-date'`, is genuinely unparseable — stays green throughout
both mutations, which is exactly why a suite built only from that one case
would never have caught this: `NaN` is the failure mode a NaN check handles
by construction. The reverse mutation —
over-tightening the round trip by comparing the full ISO instant
(`new Date(ms).toISOString() === date`) rather than the bare date slice —
gives `4 failed | 15 passed (19)`: every test that supplies an explicit
`date:` option now falls back to today incorrectly, "accepts a genuine leap
day rather than rejecting it as malformed" among them, confirming that test
would catch a guard that swung too far the other way, not only one that
doesn't swing far enough. All three restorations return `19 passed (19)`.

_`eventDates` ignoring the kind filter._ Swapping `mine.map(...)` for
`filtered.map(...)` inside `eventDates` gives `1 failed | 18 passed (19)`,
isolated to "dots a day when anything is scheduled on it, even under a kind
filter that hides that day's own row" — which requests `2026-05-21` under
`kind: 'lab'` (that day's only row, `cal_psy101_7_1`, is a lecture) and
expects the day's own dot to survive regardless. "Reports every date holding
an event, for the calendar's dots," which only ever calls with the default
`kind: 'all'`, stays green under the same mutation: with nothing being
filtered out, `mine` and `filtered` are the same array, so that assertion
alone cannot tell an unfiltered `eventDates` apart from one filtered before
the dots are read — exactly the gap the second test exists to close.
Restoring `mine.map(...)` returns `19 passed (19)`.

_The week grid._ Two independent mutations were tried, both against "builds
a Monday-to-Friday week with each day on its own date and its own events,"
which asserts the full five-date sequence rather than looking up one date at
a time. Dropping the `i * DAY_MS` offset (`new Date(monday.getTime())` for
every day) reproduces "the same day five times" directly: `1 failed | 18
passed (19)`, the returned `dateIso` array reading `['2026-05-18',
'2026-05-18', '2026-05-18', '2026-05-18', '2026-05-18']` against an expected
ascending sequence. Changing `mondayOf`'s `back` calculation from `weekday - 1`
to `weekday` (a plausible off-by-one, treating Wednesday's `getUTCDay()` of
`3` as three days back rather than two) shifts the whole week one day early
and gives `2 failed | 17 passed (19)` — the week-grid test itself, and
"headings read the viewed date in UTC, whatever day is on screen," whose
`weekHeading` assertion also reads `mondayOf`'s output and catches the same
shift independently (`'Week of Sunday, 17 May 2026 – Thursday, 21 May 2026'`
against an expected Monday-to-Friday span). Restoring either mutation returns
both files to green.

That same week-grid test's ordering claim needed its own proof of a
different kind: the day-events test right above it — "shows only that day's
events, in start-time order" — turned out to be provably incapable of
catching a missing sort. `calendarEvents`' four rows for 2026-05-20 are
already authored start-time-ascending in `src/fixtures/activity.ts`, so
`onDay`'s plain `.filter()` preserves exactly that order on its own; removing
`toPlannerEvents`' trailing `.sort((a, b) => a.topPx - b.topPx || a.column -
b.column)` entirely and running the suite as it stood before this test
existed (fourteen cases, no `cal_orderprobe_*` mock) gave `14 passed (14)` —
no failure at all, the day-order and week-count assertions
both agreeing with the unsorted output purely because the fixture's authoring
order and the correct sorted order happen to coincide. `src/fixtures/activity.ts`'s
own comment on `calendarEvents` names exactly this risk for the layout
column-splitting; it turned out to apply to this query's own sort as well.
"Sorts by start time even when the source data is not, unlike the case
above" closes the gap using the same technique `enrollment.test.ts`'s
`crs_sortprobe` and `notifications.test.ts`'s `usr_sortprobe` already
established: `vi.mock('@/fixtures/activity', importOriginal)` merges three
synthetic rows — `cal_orderprobe_mid`, `_late`, `_early`, authored in that
order — onto `crs_psy101` (a course `usr_donna` is already enrolled in) on
2026-05-25, a date nothing else in the fixture set touches. Re-running the
same sort-removal mutation against the finished suite gives `1 failed | 18
passed (19)`, failing only the new test (`['cal_orderprobe_mid',
'cal_orderprobe_late', 'cal_orderprobe_early']` against an expected
earliest-to-latest order) while "shows only that day's events" stays green
throughout, exactly as it did before the new test existed. Restoring the sort
returns `19 passed (19)`. Because the mock is file-scoped, every other test
in the file now sees three extra rows on 2026-05-25; "reports every date
holding an event" and the kind-filter dot test were both updated to expect
`2026-05-25` alongside the three real dates for this reason, not because
either assertion's own claim changed.

_The hour gutter and `gridHeightPx`._ Both are asserted against literal
values computed independently of the constants `getPlanner` derives them
from, not by re-deriving the same formula inside the test — the risk this
section was built to guard against. Dropping `hourLabel`'s `.padStart(2,
'0')` gives `1 failed | 18 passed (19)`, the label array reading `'8am'` in
place of `'08am'` for the opening hour and `'1pm'` through `'6pm'` for every
afternoon one. Changing `hourCount`'s formula from `endHour - startHour + 1`
to `endHour - startHour` (a plausible off-by-one on an inclusive range) drops
the grid's closing hour entirely — `'06pm'` missing from an otherwise-correct
eleven-to-ten-element label array, `1 failed | 18 passed (19)`. Isolating
`gridHeightPx` specifically from that same off-by-one (restoring `hourCount`,
then instead adding `DAY_WINDOW.gapPx` into the height formula alone) gives
`890` against an expected `880`, `1 failed | 18 passed (19)`, confirming the
literal catches a wrong height even when the label array it sits beside in
the same test is untouched. All three restorations return `19 passed (19)`.

_Field mapping._ "Maps every field a row needs, not only its id" reads one
event with a lesson (`cal_psy101_6_1`, the `lessonHref` branch) and one
without (`cal_psy101_6_extra`, the `courseHref` fallback), so both branches
of the `href` decision are exercised rather than whichever one a single
sample event happens to hit. Swapping `KIND_LABEL`'s `lecture`/`lab` entries
gives `1 failed | 18 passed (19)` (`'Lab'` where `'Lecture'` was expected on
`cal_psy101_6_1`). Reading `courseCode` off the raw `courseId` instead of the
`courses`-keyed lookup gives the same `1 failed | 18 passed (19)`
(`'crs_psy101'` against an expected `'PSY101'`). Always returning
`courseHref` regardless of `unitId`/`lessonId` gives `1 failed | 18 passed
(19)` on the lecture's own `href` assertion, which expects the full
`lessonHref` path. Reading `formatEventTime(e.endsAt)` instead of
`e.startsAt` gives `1 failed | 18 passed (19)` (`'11am, 20 May'` against an
expected `'9am, 20 May'`, the lecture's start). Swapping `topPx`/`heightPx`
between each other is the one mutation here with a wide blast radius rather
than a narrow one: because `toPlannerEvents`' own sort keys off `topPx`,
corrupting it also scrambles the day's event order, giving `4 failed | 15
passed (19)` — the field-mapping test itself, "shows only that day's events,
in start-time order," "sorts by start time even when the source data is not,"
and "falls back to every kind when the filter is not one it knows," all four
depending on events landing in the geometrically-correct sequence the swap
destroys. Every mutation in this paragraph reverts to `19 passed (19)`.

_Collision wiring and the now-line._ Hardcoding `column: 0, columnCount: 1`
on every mapped event — bypassing `layoutDayEvents`' own column assignment
entirely, while still calling it for `topPx`/`heightPx` — gives `1 failed |
18 passed (19)`, isolated to "splits the colliding pair into two columns and
leaves the rest at one" (`cal_psy101_6_2`'s `columnCount` reading `1` instead
of `2`); `day-layout.test.ts` already proves the column algorithm itself in
detail; this test proves only that `getPlanner` actually reads what it
returns rather than discarding it. Building the now-line's window from
`dateKey(now)` instead of the requested `dateIso` — using the clock's own
calendar day regardless of which day is on screen — gives `1 failed | 18
passed (19)`: viewing `2026-05-21` while `now` sits on `2026-05-20` now draws
a marker (`{ topPx: 160, timeLabel: '10:00' }`) where the test expects `null`,
because the mutated window always represents `now`'s own day rather than the
one actually being viewed. "Draws the now-line on today at the right
offset..." asserts the exact `{ topPx, timeLabel }` pair on the default day
rather than only its non-nullness, precisely so a correctly-wired-by-accident
`now`/window pair — non-null for the wrong reason — would still have
something concrete to disagree with; this mutation demonstrates the failure
mode that assertion exists to catch even though the specific number it
produces here (`160`) happens to be right, since the default day and `now`'s
own day are the same date. Both mutations revert to `19 passed (19)`.

_`view` and `kind` defaults._ Inverting the `view` ternary
(`options.view === 'week' ? 'day' : 'week'`) gives `1 failed | 18 passed
(19)`, isolated to "defaults to the day the clock falls in" — the only test
that reads the `view` field itself; every other test either passes `view:
'week'` explicitly or never inspects the field, since `view` only labels
which of `dayEvents`/`weekDays` the caller should render and does not gate
which one gets computed. Inverting the kind filter's predicate
(`e.kind !== kind` in place of `e.kind === kind`) gives `2 failed | 17 passed
(19)`: "filters to a single kind" fails directly, and the kind-filter dot
test fails alongside it because `kind: 'lab'` now _excludes_ every lab and
keeps everything else, so `2026-05-21`'s lecture survives into `dayEvents`
where the test expects it filtered away. Dropping `FILTERABLE.includes(...)`
from the kind guard (accepting any truthy string as a real kind) gives `1
failed | 18 passed (19)`, isolated to "falls back to every kind when the
filter is not one it knows" — `kind: 'nonsense'` now filters to
`e.kind === 'nonsense'`, matching nothing, where the correct behaviour is to
fall back to `all` and return every one of that day's four events. All three
restorations return `19 passed (19)`.

_Headings._ Changing `dayHeadingFor`'s `weekday` option from `'long'` to
`'short'` gives `1 failed | 18 passed (19)` (`'Wed, 20 May 2026'` against an
expected `'Wednesday, 20 May 2026'`) — proof that `date-safety.test.ts`'s
silence on this function is not itself proof the formatting is correct, only
that it isn't wrong in the one specific way that scanner checks for; the
literal-string assertion is what actually pins the format. Changing
`weekEnd`'s offset from `monday.getTime() + 4 * DAY_MS` to `+ 5 * DAY_MS`
gives the same `1 failed | 18 passed (19)`, the week heading's closing date
reading `'Saturday, 23 May 2026'` in place of the intended Friday. Both
restore to `19 passed (19)`.

**Wiki page this feeds:** Architecture-Overview.md

## Gradebook query: assembling a course view from four already-scoped facts

**Audience:** Contributors building the gradebook screen, or anything else
that needs one course's grade, unit chain, and weekly breakdown for one
learner.

**Public surface:** `getGradebook`, `defaultGradebookCourseId`,
`GradebookView`, `GradebookTab`, and `ChainNode` in
`src/server/queries/gradebook.ts`. Consumes `enrolledCourseIds`, `isEnrolled`,
and `unitStatesFor` from `src/server/queries/enrollment.ts`;
`computeCourseGrade` from `src/server/grading/compute.ts`;
`groupItemsIntoWeeks` from `src/server/derive/grade-weeks.ts`;
`deriveCourseProgress` from `src/server/derive/course-progress.ts`.

**What a reader must understand:** `getGradebook(userId, courseId, now)`
gates on `isEnrolled`, then reads `unitStatesFor` once for the unit chain and
the learner's own progress, filters `gradeCategories` and `gradeItems` to the
course, filters `grades` to the learner, and hands those to
`computeCourseGrade` and `groupItemsIntoWeeks` — nothing here recomputes what
those two functions already own. `progress` comes straight off
`unitStatesFor`'s return rather than a second `lessonProgress.filter((p) =>
p.userId === userId)`, the same reuse `getCourseList` and `getCourseDetail`
already make: `unitStatesFor` filters that array once for every caller, and a
second filter here would be the copy-three-lines problem the query preamble
entry above this one exists to close, reopened one file later.
`defaultGradebookCourseId` prefers the first enrolled course holding a graded
item over the first enrolled course outright, so a URL naming no course does
not open on one of PHY101, PHI102, or POL101 — the three with no grade
categories at all — and show an em-dash above an empty page.

A second learner, `usr_carl`, is enrolled in one course he shares with Donna
and holds one mark on an item she also sat, scored differently
(`src/fixtures/catalog.ts`'s `enrollments`, `src/fixtures/assessment.ts`'s
`grades`). Confirmed by mutation: dropping `grades.filter((g) => g.userId ===
userId)` in favor of the unfiltered `grades` array and running `pnpm vitest
run src/server/queries/gradebook.test.ts` gives `2 failed | 13 passed (15)` —
"scores the course from the named learner's grades and nobody else's" fails
on Carl's own view, which now carries all four of Donna's items alongside his
one (`expected [ 'gitm_psy101_assignment_1', …(3) ] to deeply equal [
'gitm_psy101_quiz_1' ]`), and "derives the course letter rather than reading
a stored one" fails on Donna's own view for a different reason: `gradeByItem`
is a `Map` keyed by `gradeItemId`, so Carl's 14/20 mark on the item they share
overwrites Donna's 18/20 one, turning her B+ into a B− even though every
other row is still hers alone. Restoring the filter returns both to green.
The same fixture pair also proves `isCurrent`: hardcoding it to `false`
gives `1 failed | 14 passed (15)`, failing only "offers a tab per enrolled
course and marks the one being shown" with `expected [] to deeply equal [
'PSY101' ]`.

Filtering `gradeItems` by course and filtering `gradeCategories` by course are
each individually unproven by this suite, though the pair together is not.
`groupItemsIntoWeeks` and `computeCourseGrade` both cross-reference an item
against the _categories_ list they are given, dropping any item whose
`categoryId` isn't in it — a course-scoping `groupItemsIntoWeeks` already
owns, documented in the entry above this one. So a foreign item let through
by a dropped `items` filter still can't resolve a category from an
already-scoped `categories` list, and a foreign category let through by a
dropped `categories` filter has no item in an already-scoped `items` list
that references it. Confirmed by mutation: replacing `gradeItems.filter((i)
=> i.courseId === courseId)` with the bare `gradeItems` and running the
gradebook suite gives `15 passed (15)`, no failure at all; the SOC101
Durkheim assignment that mutation is meant to surface never appears, because
`categories` is still scoped to PSY101 and nothing in an unfiltered `items`
array carries a PSY101 `categoryId`. Replacing the `categories` filter
instead, leaving `items` filtered, gives the identical `15 passed (15)` for
the mirror reason. Only removing both together reproduces the leak: `2
failed | 13 passed (15)` — "shows an em-dash for a course with nothing
graded" fails because PHY101, with every category and item in the fixture
set now visible to it, computes a real B+ instead of nothing (`expected
'B+' to be '—'`), and "groups this course's items into weeks and no other
course's" fails with the Durkheim assignment present as predicted. Restoring
both filters returns `15 passed (15)`. The two filters are not redundant as
a matter of code — `items` and `categories` answer different questions, and
a course whose fixture data someday violates the one-categoryId-per-course
shape assumed above would need both — only the specific single-filter
mutation tried here turns out to be already caught one layer down.

Auditing every assertion against the mutation it reads as though it catches
turned up five real gaps. Three closed without adding a synthetic fixture
module, because a real learner already in the fixture set happened to fit.
"Offers a tab per enrolled course" lists all six of Donna's tabs in catalog
order — the same order `courses` itself is authored in, and the same order
`enrollments` was authored in for her — so a version of `getGradebook` that
lists every course rather than only the enrolled ones (`tabs:
courses.map(...)`, no `.filter((c) => enrolled.has(c.id))`) once returned
the identical six-code array for Donna, telling nothing apart. Carl's own
tabs were never checked, and his one-course enrollment is exactly the fact
that tells a filtered list from an unfiltered one apart — "scopes Carl's
own tabs to the one course he is enrolled in" reads `getGradebook('usr_carl',
...).tabs` and expects `['PSY101']` alone. Confirmed by mutation, dropping
the enrollment filter and running the current suite gives `2 failed | 13
passed (15)`, not one: Carl's test fails as expected
(`expected [ 'PSY101', 'SOC101', …(4) ] to deeply equal [ 'PSY101' ]`), and
Donna's now fails alongside it, gaining a seventh tab, `'CPL100'`
(`expected [ 'PSY101', 'SOC101', 'MAT201', …(4) ] to deeply equal [
'PSY101', 'SOC101', 'MAT201', …(3) ]`) — a side effect of
`crs_completeprobe`, the course built below to pin the `statusLabel`
boundary, sharing this file's mocked `courses` array. Donna is not enrolled
in it, so an unfiltered tabs list now leaks it into her view too. This is
not a second deliberate proof: it is incidental to a course added for an
unrelated reason, and would vanish if that course's mock were ever removed
or scoped to its own file. Carl's test is the one built to catch this and
the one that keeps catching it regardless of what else this file happens to
mock alongside it. Separately, "refuses a course the learner is not
enrolled in" calls `getGradebook` with `'usr_nobody'`, an id with no row in
`src/fixtures/users.ts` at all — not merely one with no enrollment.
`getGradebook` returns `null` from two independent places:
`!isEnrolled(userId, courseId)` first, and `!learner` (the `users.find`
lookup) second, and `'usr_nobody'` satisfies the second regardless of the
first — deleting the `isEnrolled` check entirely and running that one case
alone still passes. "Refuses a course a real, unenrolled learner is not
enrolled in" calls the same function with `'usr_anisha'` instead — a real
row in `users`, with zero rows in `enrollments` — and isolates the gate:
confirmed by mutation, removing `isEnrolled` and running the full suite
gives `1 failed | 14 passed (15)`, isolated to that one test (`expected
{…} to be null`, a full PSY101 view returned instead), the same argument
`course-detail.test.ts`'s "returns null for a real course a learner is not
enrolled in" already makes for `getCourseDetail`, with `usr_anisha` for the
same reason. And "carries one chain node per unit, in ordinal order" checked
every state was merely defined, never which state each unit held — replaced
with the exact eight-state array `src/server/derive/parity.test.ts` already
pins for PSY101 at `REFERENCE_NOW` (`done` ×5, `current`, `available`,
`locked`); confirmed by mutation, hardcoding every chain node's `state` to
`'available'` gives `1 failed | 14 passed (15)`, failing only that
assertion.

A fourth gap needed one synthetic learner, because no real one disambiguates
it: "opens on a course that actually has marks in it" pins
`defaultGradebookCourseId('usr_donna')` to `'crs_psy101'` — both Donna's
first enrolled course and the first one holding a mark, so a version of the
function that drops the marks-seeking `withMarks` lookup entirely (`return
courses.find((c) => enrolled.has(c.id))?.id ?? null`) returns the identical
id; Donna is enrolled in every course, PSY101 first and already marked, and
Carl is enrolled in exactly one, so neither tells the two implementations
apart. `usr_markprobe` exists only in this test file, mocked into
`enrollments` (`@/fixtures/catalog`) and `grades` (`@/fixtures/assessment`)
via the same `importOriginal`-merge technique `enrollment.test.ts` and
`notifications.test.ts` already established, each additive and leaving every
other test's inputs untouched: enrolled in SOC101 (ahead of MAT201 in
catalog order, no mark) and MAT201 (one mark, on `gitm_mat201_homework_1`).
"Prefers a marked course over the merely-first-enrolled one" pins the answer
at `'crs_mat201'`; confirmed by mutation, the same `withMarks`-dropping
change gives `1 failed | 14 passed (15)`, failing only that test (`expected
'crs_soc101' to be 'crs_mat201'`) while the original `usr_donna` and
`usr_nobody` cases stay green throughout.

A fifth gap, and a sixth in the shape of four untouched fields, were found
the same way and left open rather than closed, because closing either would
need a course or a chain shape nothing in the fixture set — real or
synthetic-but-proportionate — currently has occasion to produce. "Carries
one chain node per unit, in ordinal order" reads PSY101's ordinals and finds
`[1, 2, 3, 4, 5, 6, 7, 8]` — the same order `src/fixtures/content.ts` already
authors PSY101's units in — so a version of `getGradebook` that reads units
straight from `@/fixtures/content` and filters by course, bypassing
`unitStatesFor`'s sort entirely, produces the same array; confirmed by
mutation, replacing `courseUnits.map(...)` with `units.filter((u) =>
u.courseId === courseId).map(...)`, imported directly from
`@/fixtures/content`, still gives `15 passed (15)`. `unitStatesFor`'s own
sort already has independent proof against an out-of-order fixture course in
`enrollment.test.ts`, so nothing about `getGradebook` itself proves it
relies on that sort rather than incidentally agreeing with already-ordered
source data; reproducing that proof here would need a second course
authored out of ordinal order, mocked across both `catalog.ts` and
`content.ts` together, to make a real chain node exist for it at all.
"Shows an em-dash for a course with nothing graded" reads PHY101, which has
zero grade categories and therefore nothing graded — the same fact stated
two ways. Swapping the em-dash condition from `computeCourseGrade`'s own
null return (`courseGrade ? courseGrade.letter : '—'`) to a check against
category count instead (`categories.length === 0 ? '—' :
courseGrade!.letter`) — reading "nothing to grade" off the wrong one of
those two facts — still passes both the B+ assertion and the em-dash one;
confirmed by mutation, making that swap still gives `15 passed (15)`. No
course in the fixtures holds categories that are not yet fully graded —
PSY101, SOC101, and MAT201 all have marks already, PHY101, PHI102, and
POL101 all have zero categories, and `crs_completeprobe` (built below to
pin the `statusLabel` boundary) has zero categories too, the same shape as
the three real ungraded courses rather than the shape this gap needs — so
nothing distinguishes "this course's category weights resolve to nothing"
from "this course simply has no categories to weigh" for any input this
suite supplies. This is a distinction the current fixture data has no way
to express, not merely one this suite happens not to exercise: closing it
needs a course with at least one `GradeCategory` row and at least one
`GradeItem` row, but zero rows in `grades` for any of that course's items —
a course mid-term, syllabus published, nothing marked yet. No course in
`src/fixtures/assessment.ts` has that shape today. Adding one would let a
test assert the em-dash appears from `computeCourseGrade`'s own null
return specifically, not from an empty `categories` array standing in for
it — the two conditions this paragraph shows can otherwise coincide on
every course this fixture set currently has. Four of `GradebookView`'s
eight fields — `courseName`, `learnerProgram`, `progressPercent`, and
`statusLabel` — carried no assertion at all before "carries the learner and
course-level facts alongside the tabs" was added, reading
`src/server/derive/parity.test.ts`'s own pinned 70% for Donna's PSY101
progress rather than a freshly guessed number. Confirmed by mutation, each
field independently reverted and corrupted one at a time: `courseName` and
`learnerProgram` each give `1 failed | 14 passed (15)`, isolated to that
one test — neither is read by the boundary cases added just below.
`progressPercent` and `statusLabel` each give `3 failed | 12 passed (15)`
instead, because both boundary cases assert those two fields directly: the
field-corruption test fails as before, and so do "labels a course Complete
only once every required lesson is done" and "still reads In-progress one
required lesson short of Complete."

Having an assertion on `statusLabel` was not the same as pinning the
boundary it turns on. `statusLabel` reads `progressPercent >= 100 ?
'Complete' : 'In-progress'`, and the one case above sits at 70% — every
value from 71 up through 100 keeps that one case's `'In-progress'` answer
correct, so changing the threshold to anything in that range left the suite
green. No real fixture course reaches 100% for any learner, so this needed
a course built for the purpose: `crs_completeprobe`, a hundred required
lessons generated rather than hand-listed, mocked in alongside two learners
who exist only for this file — one who has finished every lesson, one who
is one short. "Labels a course Complete only once every required lesson is
done" reads the first at exactly 100%; "still reads In-progress one
required lesson short of Complete" reads the second at 99%. Confirmed by
mutation, both directions independently: raising the comparison's
threshold to `>= 71` gives `1 failed | 14 passed (15)`, failing only the
99% case; raising it to `>= 101` gives `1 failed | 14 passed (15)`, failing
only the 100% case. Between them, the two close the entire range a
threshold could silently move through — 71 pins the low end the 70% case
already reached, 99 pins everything up to but not including the true
boundary, and 100 pins the boundary itself.

A second learner sharing a grade item with the first turned out to be
exactly the shape a green suite does not catch on its own — found one file
over, not in this one. `src/server/derive/grade-weeks.test.ts`'s own
`psyWeeks()` helper, which most of that file's tests read through, passed
the fixture set's entire, unfiltered `grades` array into
`groupItemsIntoWeeks`, which keys grades by `gradeItemId` in a `Map`. Carl's
mark on `gitm_psy101_quiz_1` sits later in that array than Donna's mark on
the same item, so it silently won the Map's last-write-wins semantics: every
call through `psyWeeks()` scored Donna's week 4 from Carl's 14 points, not
her own 18, from the moment his fixture row landed. Nothing in that file
asserted on week 4's content — only its presence in the returned
week-number list — so the whole suite, this one included, kept reporting
green. Confirmed directly rather than inferred: before the fix,
`psyWeeks().find((w) => w.weekNumber === 4)!.items[0]!.points` read `14`.
`psyWeeks()` and the file's four other call sites that read `grades`
unfiltered were repointed through a `mine()` helper — the same
owner-scoping every production query here already applies before calling a
function exactly like this one — and "scores week 4 from Donna's own quiz
mark, not a mark that happens to share the same item id" now pins the
previously-unchecked value directly. Confirmed by mutation: reverting
`psyWeeks()` alone to the unfiltered array gives `1 failed | 21 passed
(22)` in that file, failing only the new test (`expected 14 to be 18`).

Running the whole suite after adding a second learner and getting every
test to pass answers one question — does the existing code still produce
the outputs its tests already assert — and not the question that actually
matters when the fixture set changes shape: does every helper that reads a
whole fixture array unfiltered still compute what its own name claims. A
second learner sharing an enrollment or a grade item with the first is
precisely the shape that slips through that gap, because it changes what a
`Map` keyed by a shared id resolves to without changing whether any
_existing_ assertion still holds. It will keep being that shape for a
third learner, a fourth, or any fixture addition that lets two rows collide
on the same key — a contributor adding one should grep for every test
helper that reads a fixture array whole, the way `psyWeeks()` did, rather
than trust a green run to mean nothing moved underneath it.

**Why it is this way:** Every filter this query applies is a single line
scoping one already-imported array to one course or one learner, matching
the shape `enrolledCourseIds`, `isEnrolled`, and `unitStatesFor` established
one file over — this query adds no new scoping technique, only new places to
apply the existing one. That two of those filters turned out to overlap in
what they each independently prevent is a property of `groupItemsIntoWeeks`
and `computeCourseGrade`'s own category-keyed matching, not a reason either
filter here is optional: a category and an item that happen to share a
foreign course today would not necessarily still do so if `GradeCategory`
and `GradeItem` ids ever stopped being namespaced per course, and dropping
either filter would remove one line's worth of code for a saving that never
shows up in a profiler. A comment claiming a specific edit breaks a specific
test is a claim about a mutation that was run once, and every claim of that
shape above was re-run against these fixtures rather than taken on faith —
which is what separated the assertions worth strengthening from the ones
left as documented, open questions. Six gaps closed on a fact this fixture
set already had (Carl's own tabs, Anisha's real non-enrollment, PSY101's
pinned progress and chain states, a two-course learner with marks on the
second course only) or on one built for the purpose (`crs_completeprobe`
and its two learners, generated rather than hand-listed, exist only to give
the `statusLabel` boundary a value to sit exactly on and a value to sit one
short of). Two stayed open: proving `getGradebook` relies on
`unitStatesFor`'s sort rather than agreeing with it by chance, and telling
"nothing graded" apart from "nothing to grade," would each need a course
shaped a way none of PSY101, SOC101, MAT201, or `crs_completeprobe` is,
built either as a second synthetic course spanning two mocked fixture
modules at once or as a change to the real catalog with a blast radius past
this one file — neither corner of `getGradebook`'s own logic is where
either question actually turns on today's fixtures.

None of that six-and-two accounting would have caught the gap that turned
out to matter most, because it was never in `gradebook.ts` or its own test
file at all. `grade-weeks.test.ts`'s `psyWeeks()` helper had been silently
scoring Donna's week 4 from Carl's mark, not hers, since the moment his
fixture row landed — invisible to every check this entry describes, none
of which touch a different file's test helper. Running the whole suite and
getting green is not the same claim as running the whole suite and
confirming nothing changed underneath it; the difference is exactly the
shape a second learner sharing an id with the first produces, and only
grepping every place a fixture array gets read whole, rather than trusting
that a passing run means nothing moved, finds it.

**Wiki page this feeds:** Architecture-Overview.md

## Two tokens for the planner and the chain: a derived blue, and a hatch that stays out of the contrast suite

**Audience:** Contributors building the planner's hour gutter or its day grid, or anyone adding a new token to `theme.css` and weighing whether it belongs in `theme.contrast.test.ts`.

**Public surface:** `--accent-blue-strong` and `--planner-stripe` in `theme.css`, aliased as `--color-accent-blue-strong` / `--color-planner-stripe` in `globals.css` (Tailwind's `text-accent-blue-strong` / `bg-planner-stripe`). `--accent-blue-strong` joins `SURFACE_SAFE_TEXT` in `theme.contrast.test.ts`.

**What a reader must understand:** `--accent-blue` (`#3E7BFA`) is the planner's own blue, but it measures 3.88:1 against `--background`/`--card` and 3.64:1 against `--muted` — under AA for text on every one of them, the same shortfall `--pill-blue` already works around for the lecture pill by reaching for the deeper `#0050A3` instead. The hour gutter needs that same substitution for running text rather than a pill, so `--accent-blue-strong` is `#0050A3` in the light theme, measured at 7.85:1 on `--background`/`--card` and 7.37:1 on `--muted` — the same relationship `--primary-strong` already has to `--primary`.

The dark value was not picked and then checked; it was found by checking. Adding `--accent-blue-strong` to `SURFACE_SAFE_TEXT` with no dark override at all — so it fell through to the light theme's own `#0050A3` — failed all three dark assertions at once: `--accent-blue-strong on --background is 2.40:1`, `on --card is 2.22:1`, `on --muted is 2.08:1`, all against the 4.5:1 floor. `#5B9BFF`, the next value tried, cleared every surface: 6.81:1 on `--background`, 6.28:1 on `--card`, 5.88:1 on `--muted` — the figures now recorded beside the token itself, in the same comment style `--primary-strong` already uses.

`--planner-stripe` is a different kind of token. It is the day grid's diagonal hatching — paint across a span of cells, not a glyph and not the edge of a control — so neither the 4.5:1 text floor nor WCAG 1.4.11's 3:1 non-text floor applies to it, for the same reason `theme.css`'s own comment already gives for `--border`: a decorative marking that separates or distinguishes regions of a surface, carrying no meaning that depends on this particular value being the one that identifies anything, sits outside 1.4.11's scope, which reaches only graphical objects *required* to understand content. The cells the hatch covers stay identifiable by their position in the grid and by whatever is or is not scheduled on them; the hatch reinforces that, it does not carry it alone. `theme.contrast.test.ts` gains no pairing for it. It still needs a dark value of its own, because the light theme's `rgba(214, 222, 231, 0.20)` is a pale grey that would all but disappear against a dark canvas; the dark theme instead washes the grid in `rgba(255, 255, 255, 0.06)`, a white hatch at low alpha rather than the light theme's grey one — the same light-to-dark substitution the shadow tokens above it already make, trading a tint calibrated for a light surface for one calibrated for a dark one instead of carrying either forward unchanged.

**Why it is this way:** A token added to `SURFACE_SAFE_TEXT` is only as trustworthy as the failure it was checked against. Both new assertions were watched red before they were watched green: the dark theme's three checks failed at 2.40:1 / 2.22:1 / 2.08:1 before `#5B9BFF` was tried, and — separately — setting the *light* value to `--accent-blue` itself (`#3E7BFA`, the value the design specifies and the one this token exists to avoid) failed the light theme's own three checks, reporting `--accent-blue-strong on --background is 3.88:1`, `on --card is 3.88:1`, and `on --muted is 3.64:1`, before the token was restored to `#0050A3`. Both mutations were reverted and the full suite returned to `Test Files 1 passed (1)`, `Tests 84 passed (84)` — six more than the 78 that passed before either token existed, one triple of surfaces for each theme.

**Wiki page this feeds:** Design-System.md

## Notification row and empty state: an accessible name for what the design only paints, and a ring derived rather than asserted

**Audience:** Contributors building anything else that lists a `NotificationView`, anyone touching `NotificationRow`'s kind-to-colour map or the notifications screen's empty state, or anyone adding another hand-built WCAG 1.4.11 boundary check to `theme.contrast.test.ts`.

**Public surface:** `NotificationRow` (`src/components/olive/notifications/notification-row.tsx`), taking `row: NotificationView`. `NotificationsEmpty` (`src/components/olive/notifications/notifications-empty.tsx`), taking no props. `src/app/(learn)/notifications/page.tsx`, an async server component that awaits `getNotifications(CURRENT_USER_ID, REFERENCE_NOW)` and switches between the two on `rows.length`. `theme.contrast.test.ts` gains one new `describe.each` block, "notification row unread ring," reusing its existing `paintedAlpha` and `compositeRatio` helpers rather than adding new ones.

**What a reader must understand:** `NotificationRow` is a `Link` laid out `36px 1fr auto`: an `aria-hidden` circle carrying the kind's icon as its first child, the body and time label, then a trailing chevron. `NotificationView['kind']` carries no colour or icon of its own — the same discipline `src/fixtures/notifications.ts`'s own comment already lays out for the fixture layer generally — so `NotificationRow`'s own `KIND_STYLE` constant owns that judgement call, the same way `LessonCard`'s `KIND_FILL` already does for lesson kinds one directory over: `due` → `doc` on `bg-destructive`, `lesson` → `video` on `bg-pill-blue`, `grade` → `check` on `bg-primary`, `message` → `mail` on `bg-pill-yellow`. Every fill is one of the four pairs `theme.contrast.test.ts` already audits for AA text contrast against a white glyph — raw `--olive` is not among them, at 2.50:1 against white, which is why `grade`'s disc fills with `--primary` (4.59:1) rather than the brand green directly.

Radius, padding, and the gap between the three grid areas are all matched by pixel value, not token name — the same substitution `LessonCard` and `ActivityFeed` already make for radius. The source design's row is `var(--r-lg)` on its own ladder (16px there, this app's `rounded-md`, not its own `rounded-lg`, which renders 20px), `padding: 12px 16px`, and `gap: 14px` — `py-3 px-4` and `gap-3.5`, not `px-3.5` and `gap-3`.

An unread row carries two independent layers, not one stacked class list, and the split is load-bearing rather than decorative. `cn()` is `twMerge(clsx(...))`, and `bg-card` and a second background-colour utility land in the same tailwind-merge conflict group — passing both on the same element silently strips the earlier one, regardless of which condition put it there. A first version of this row did exactly that (`bg-card` unconditional, `row.isUnread && 'bg-primary/6 ring-1 ring-inset ring-primary/40'` appended after it), and every unread row lost `bg-card` entirely, falling back to whatever surface actually sat behind the `Link` — this page's `bg-muted` — rather than its own. The wash now renders on a second element instead: an `aria-hidden` overlay `span`, absolutely positioned at `inset-0` with `-z-10`, and placed *last* in the `Link`'s children (not first) specifically so the kind icon stays the link's reliable first child regardless of read state. `-z-10` alone does not guarantee "paints behind" — a negative z-index only does that within the nearest ancestor that actually forms a stacking context, the same fact `sidebar-rail.tsx`'s own overhanging tab documents at length — so the `Link` itself carries `relative isolate`, an explicit stacking context of its own, rather than leaning on some ancestor's unrelated `position` or `transform` to happen to supply one.

The ring's alpha is not the design's own 40%. At that value it measures 1.72:1 (light theme) and 2.50:1 (dark) against `--card` — both under WCAG 1.4.11's 3:1 floor for the visual information that identifies a non-text control's state, and the ring is this state's only colour-bearing indicator once the wash (below) is set aside. `theme.contrast.test.ts`'s new "notification row unread ring" block raised the alpha until its own check passed rather than asserting a chosen number: 75 is the lowest whole percent that clears 3:1 in both themes, at 3.01:1 light and 5.54:1 dark. That check reads the alpha directly out of the literal `ring-primary/75` class in `notification-row.tsx` via the existing `paintedAlpha` helper (already used for `dropdown-menu.tsx` and `table.tsx`'s own composited surfaces), so lowering the class back towards 40 fails the suite instead of leaving it quietly wrong — and the component's own docstring deliberately does not restate that class as a literal string in prose, since `paintedAlpha`'s regex runs against the raw, uncommented-out file text and takes the first match it finds.

`compositeRatio(theme, foreground, surface, alpha, backdrop)` was built for a *text* foreground sitting on a composited surface, not for a composited surface measured against the very backdrop it sits on — but a translucent boundary drawn with `ring-inset` is exactly that second case, and the arithmetic is identical once `foreground` and `backdrop` are the same token: `compositeRatio(theme, '--card', '--primary', alpha, '--card')` computes "the ring's own composited colour, contrasted against the plain `--card` immediately either side of it," reusing the existing helper rather than adding a second one that would duplicate it.

The wash (`bg-primary/6`) stays unaudited, the same way the video stage seek rail's own resting track stays unaudited a few blocks above it in the same file: at 6% it measures 1.08:1 light / 1.12:1 dark against `--card`, nowhere near 3:1. It is left that way on purpose, recorded rather than silently accepted — it is not this state's sole indicator, the ring already clears 3:1 on its own, and the visually-hidden "Unread." span (below) covers the fact for anyone the paint doesn't reach at all.

`NotificationsEmpty` reproduces the design's generic `.card` rule, not `.notif`'s — it is a standalone card, not a row in a list of them. `.card`'s radius is `var(--r-xl)` in the design's own scale, 20px there, which this app's ladder names `rounded-lg` (`rounded-xl` here would be 24px, one step too far) — the same translation `RightRailCard` and `video-stage.tsx`'s outer frame already make for the same design rule — and it takes `.card`'s `shadow-card-lg`, not `NotificationRow`'s own single-pixel hairline, because it is genuinely reproducing a different rule than the row does.

`NotificationsEmpty` renders whenever `rows` is empty. `getNotifications`'s `rows` holds every notification the learner has, read or unread — only `unreadCount` filters by read state — so an empty `rows` means the learner has no notification record at all, not merely that every one has been read; there is no third, distinct "nothing new" state for this component to reach for.

**Why it is this way:** A first pass at this pair shipped with `bg-card` silently stripped on every unread row and a ring that never cleared 3:1 in either theme — both real defects, neither caught by the suite that shipped alongside them, because nothing in it inspected the row's actual background composition and nothing measured the ring against WCAG's non-text floor at all. Both are fixed here the way the rest of this codebase's contrast work already is: derived and pinned to a test that fails without the fix, not patched and asserted from a guess.

Every assertion behind this pair of components — the original eight, plus two added for this round — was watched failing before it counted. Four of the original eight were checked against the eight-test file, before this round's two additions changed the denominator (both quoted again below at their current count). "Is a link to where the notification points" was checked by hardcoding the `Link`'s `href` to `"#"`: `1 failed | 7 passed (8)`, isolated to that one test (`expected href="/courses/crs_soc101", received href="#"`). "Announces unread rather than only tinting them" was checked by deleting the visually-hidden "Unread." span, giving `1 failed | 7 passed (8)` on that test alone (`Received: Assignment due in 2 hours Just now`, no "Unread" anywhere in the computed accessible name). "Says nothing about unread on a row that has been read" was checked the mirror way — rendering the span unconditionally rather than gating it on `row.isUnread` — giving `1 failed | 7 passed (8)`, this time failing the read-row test instead while the unread-row test stayed green, confirming the two pin opposite conditions rather than one vacuously implying the other. The four `it.each` fill assertions were checked together by shuffling `KIND_STYLE`'s four circle classes one step over, failing all four at once (`4 failed | 4 passed (8)`) — each case checks its own kind's fill, not merely that *some* audited class exists somewhere in the row.

The "hides the kind icon" assertion did not survive its own review. As originally written — `container.querySelector('[aria-hidden="true"] svg')` — it asks whether *any* `aria-hidden` ancestor anywhere in the row contains an `<svg>`, not whether the kind icon specifically is hidden; moving `aria-hidden` from the kind circle onto a new wrapper around the trailing chevron instead left it green. Rewritten to read `screen.getByRole('link').firstElementChild` and assert directly on that element, the same mutation now fails: `1 failed | 8 passed (9)` (`expected element to have attribute aria-hidden="true", received null`) — caught because the kind icon is now structurally guaranteed to be the link's first child (the wash overlay renders last, not first, for exactly this reason).

A ninth test, "stays opaque on its own card surface even when unread," was added to catch the class-stripping defect directly: `expect(screen.getByRole('link').className.split(' ')).toContain('bg-card')` on an unread row. Reproducing the original bug — appending `bg-primary/6` back into the same `cn()` call as `bg-card` — fails it immediately: `1 failed | 8 passed (9)` (`expected [ Array(16) ] to include 'bg-card'`), and reverting to the two-layer version returns the file to `9 passed (9)`, `11 passed (11)` across both files including `notifications-empty.test.tsx`'s unchanged two.

`theme.contrast.test.ts`'s new "notification row unread ring" block was checked the same way: temporarily lowering `notification-row.tsx`'s class back to `ring-primary/40` reproduces the design's own value and fails both themes at once — `ring-primary at 40% on --card is 1.72:1` and `ring-primary at 40% on --card is 2.50:1`, both under the asserted 3 — and restoring `ring-primary/75` returns the suite to `86 passed (86)`.

`notifications-empty.test.tsx`'s two assertions were checked the same way as before, unaffected by this round's changes: swapping the heading copy gave `1 failed | 1 passed (2)` on "says the learner is caught up," and adding a `<button>` back gave `1 failed | 1 passed (2)` on "offers no control." Every mutation above was reverted before this entry was written.

**Deviation from the source design — a visually-hidden "Unread" span:** the design carries unread state only as the wash, ring, and bold text described above. `NotificationRow` adds a `sr-only` "Unread." span as the first thing inside an unread row's link — content the design does not have — because none of its three paint-only signals reaches a screen reader and two of the three fail WCAG 1.4.11 outright. This is an addition made for a stated accessibility reason, not a gap left by an unfinished read of the design.

**Deviation from the source design — the unread ring's alpha:** the design's own value is 40%. `NotificationRow` paints 75% instead, derived rather than chosen (see above) because 40% fails WCAG 1.4.11's 3:1 non-text floor in both themes and the ring is this state's only colour-bearing indicator.

**Deviation from the source design — `--primary`, not `--olive`, for the wash and ring:** the design's own unread wash is `rgba(81,182,136,…)` — `--olive`, carried verbatim by this app. Neither the wash nor the ring paints under a white glyph, so the usual reason this codebase reaches for `--primary` over `--olive` (`--olive` fails WCAG AA behind white text, `theme.css`'s own comment on the token) does not apply here. The actual reason is a ceiling, not a text-contrast rule: `--olive` composited at *any* alpha up to and including 100% (i.e. painted fully opaque) measures only 2.50:1 against light `--card` — already the figure `theme.css` records for `--olive` against white generally — which is under the 3:1 floor this ring has to clear regardless of alpha. No amount of `--olive` could ever pass the check above in the light theme; `--primary`'s own opaque ceiling is 4.59:1, which is what gives the derivation in "Why it is this way" room to find a passing alpha at all.

**Deviation from the source design — no "Show recent" button:** the source design's own empty state carries a button that toggles its mock data into a fake non-empty list. `NotificationsEmpty` does not reproduce it: `getNotifications` has no "recent" notion separate from `rows` itself, so the button would have nowhere real to lead.

**Deviation from the source design — no "Mark all as read" button:** the design's notifications screen header carries this control. It is omitted from `src/app/(learn)/notifications/page.tsx`: it writes, `readAt` is a fixture fact rather than client state, and there is no mutation behind `getNotifications` for a button here to call.

**Wiki page this feeds:** Architecture-Overview.md

## The Calendar primitive: a modifier-to-data-attribute bridge the library doesn't provide on its own

**Audience:** Contributors building the planner's right rail, or anyone adding another `react-day-picker`-backed primitive to `src/components/ui/`.

**Public surface:** `Calendar` in `src/components/ui/calendar.tsx`, wrapping `react-day-picker`'s `DayPicker` (10.0.1) and `date-fns` (4.4.0). Signature is `Calendar(props: React.ComponentProps<typeof DayPicker>)`, so every `DayPicker` prop — `month`, `mode`, `modifiers`, `disabled`, `today`, and the rest — passes straight through.

**What a reader must understand:** `react-day-picker` 10.0.1's own DOM does not expose a caller's custom `modifiers` at all. Reading its source rather than assuming from the package's major version — `helpers/createGetModifiers.js` and `helpers/getClassNamesForModifiers.js` — shows a custom modifier only ever turns into an entry in a day cell's `className` list; nothing renders it as a `data-*` attribute. The library's own `Day` component (`components/Day.js`) destructures `modifiers` off its props specifically so it never reaches the DOM: `const { day, modifiers, ...tdProps } = props; return React.createElement("td", { ...tdProps })`. `DayPicker.js` writes eight fixed attributes onto each cell itself — `data-day` and `data-month` identify the cell, then six flag-keyed ones, `data-selected`, `data-disabled`, `data-hidden`, `data-outside`, `data-focused`, `data-today` — and nothing keyed off a caller's own modifier name.

`Calendar` closes that gap with its own `CalendarDay`, passed to `DayPicker` as `components={{ Day: CalendarDay }}`. It takes the `modifiers` object DayPicker already computed for a given cell and, for every entry that's `true` and isn't one of DayPicker's own nine internal flags (`disabled`, `hidden`, `outside`, `focused`, `today`, `selected`, `range_start`, `range_middle`, `range_end`), writes a `data-<kebab-case-name>` attribute onto the cell — `hasEvent: true` becomes `data-has-event="true"`, the same shape `data-slot` already establishes across this directory, so a caller can dot a day with `[data-has-event="true"]` in CSS rather than reaching into `react-day-picker`'s own class-name API. Six of the nine excluded keys (everything but the three `range_*` ones) coincide exactly with attributes DayPicker already writes onto the same cell through its own dedicated props — excluding them avoids a pointless duplicate assignment, not a value conflict, since both sides always compute the same boolean. The three `range_*` keys are not natively exposed as attributes at all; excluding them is a deliberate choice to keep this generic dot-a-day mechanism from also becoming the public surface for `react-day-picker`'s own selection vocabulary, which nothing in this component's required scope exercises or tests.

`classNames` maps four keys to Olive tokens, merged so a caller's own `classNames` prop still overrides any one of them: the weekday header (`UI.Weekday`) gets `text-muted-foreground-subtle text-[10px] font-bold`; a plain day cell (`UI.Day`) gets `text-xs rounded-xs`; an outside-month day (`DayFlag.outside`) adds `text-muted-foreground-subtle`; today (`DayFlag.today`) adds `bg-pill-blue text-pill-blue-foreground` — never `--accent-blue`, which measures 3.88:1 against `--background`/`--card` and fails AA behind text, the same reason the lecture pill and the planner's hour gutter both reach past it already. `showOutsideDays` defaults to `true` and `weekStartsOn` defaults to `1` (Monday), both still overridable by a caller — and both are genuine departures from `DayPicker`'s own defaults, not restatements of them: with `showOutsideDays` left unset, `!showOutsideDays` reads `true` for `undefined`, so an outside day is hidden — rendered as an empty cell with no day number — unless something sets it explicitly, which is exactly what this wrapper now does by default.

**Why it is this way:** A test asserting a specific `data-<modifier>` attribute shape is only as trustworthy as what it was checked against — a documented API or a prior major version's behaviour is not the same claim as what the installed package actually renders. Reading `react-day-picker` 10.0.1's own source (`getClassNamesForModifiers.js`, `createGetModifiers.js`, `components/Day.js`, `DayPicker.js`) and then confirming it against `container.innerHTML` from an actual render showed no native `data-<modifier>` attribute exists at all in this major — the shape exists only once `CalendarDay` was written to produce it. `calendar.test.tsx`'s "marks the days a modifier names" assertion accordingly pins behaviour this wrapper owns, not a description of `react-day-picker` itself.

Two more gaps surfaced by watching assertions fail under deliberate mutation, not by inspection alone. First, "renders the month it is given as a grid" — `getByRole('grid')` and `getByText('20')` against `<Calendar month={MAY} />` — stayed green even with `month` never reaching `DayPicker` at all: dropping the `{...props}` spread from `Calendar` and rerunning left that assertion passing, because whatever month a clock happens to land on nearly always has a 20th too, and `getByRole('grid')` is true of any month `DayPicker` renders. `pnpm vitest run src/components/ui/calendar.test.tsx` with that mutation in place gave `2 failed | 6 passed (8)` — silently missing the exact defect the assertion exists to catch. Adding `expect(screen.getByText('May 2026')).toBeInTheDocument()`, which pins the month by its caption rather than by a date nearly every month shares, turned that same mutation into `3 failed | 5 passed (8)`, this test included. Second, "shows the surrounding month's days" originally asserted `.not.toHaveAttribute('data-hidden', 'true')` alongside its text-content check; no mutation confined to this file can make those two disagree, because `DayPicker` derives a hidden cell's empty content and its `data-hidden` attribute from the same internal flag, and `CalendarDay` touches neither. That assertion was removed rather than left in as one that could never independently fail, with the reasoning recorded as a comment at its former call site.

Every token swap and defaulted prop above was watched failing before it counted. Swapping `today`'s classes for `bg-accent-blue text-white` — a real, differently-named token pair, not a typo — passed `theme.test.ts`'s own colour-literal scan untouched (it only catches a hex or `rgba()` written straight into an arbitrary-value class, not a semantically wrong token) and was caught only by this file's own "marks today with the audited pill-blue pair" test, `1 failed | 7 passed (8)`. Dropping `rounded-xs` from the day-cell classes, dropping `font-bold` from the weekday-header classes, swapping `text-muted-foreground-subtle` for the real but different `text-muted-foreground` on outside days, breaking the kebab-case conversion so `hasEvent` produced `data-hasevent` instead of `data-has-event`, and hard-coding `showOutsideDays={false}` each isolated to exactly the one test built to catch it, `1 failed | 7 passed (8)` in every case. Dropping `weekStartsOn`'s passthrough failed two tests at once — the Monday-order assertion directly, and the outside-days test's own `toHaveTextContent('27')`, because that test locates its target cell by being the grid's first outside cell, which only lands on 27 April when the grid actually opens on a Monday.

**Wiki page this feeds:** Design-System.md

## Score ring and progress chain: a numeral that survives every state, and a connector rule read off the real markup, not just its CSS

**Audience:** Contributors composing the gradebook screen out of `ScoreRing` and `ProgressChain`, or reusing either component's colour-token substitutions elsewhere.

**Public surface:** `ScoreRing` (`src/components/olive/grades/score-ring.tsx`), taking `value: string`, `label: string`, and `tone?: 'default' | 'yellow'`. `ProgressChain` (`src/components/olive/grades/progress-chain.tsx`), taking `nodes: readonly ChainNode[]` and `progressPercent: number`, reusing `ChainNode` from `src/server/queries/gradebook.ts` rather than declaring a second shape for it.

**What a reader must understand:** `ProgressChain`'s node reuses `course-journey.tsx`'s colour rulings exactly — `done` is `bg-primary text-primary-foreground`, `available` is `bg-accent text-primary-strong`, `current` is `bg-pill-yellow text-pill-yellow-foreground` — for the reasons that file's own doc comment already gives at length: `--olive` is 2.50:1 against white and 2.22:1 on `--olive-pale`, under both the 4.5:1 text floor and the 3:1 non-text floor a filled node has to clear, and `--card` is a token `.dark` redefines, so a pale wash composited over it (the design's literal `#FFF7DC` fill for `current`) reads as a muddy yellow there. What this node does not reuse is the journey's border: the design's own `.progress-chain .node` carries a 2px `border-color` that changes per state (`var(--olive-mint)` default, `var(--accent-yellow)` current, `var(--line)` locked) — reproducing any of those literally would reintroduce the exact brand-fixed-token-on-a-moving-surface problem the fill substitutions above exist to avoid, for a ring that carries no text of its own to fail a contrast floor over, so no state here carries a border at all.

Every node shows its ordinal, in every state, including `done` — the one place this component does not mirror the journey's node exactly, which swaps a `done` or `locked` unit's numeral for a check or a lock icon instead. This was not a guess: `GradesScreen`'s own real markup in the source handoff (`screens-more.jsx`, not just its CSS) settles it. It renders seven nodes — five `done` (`[2, 3, 4, 5, 6].map(...)`), one `current` (`7`), one `locked` (`8`) — and every one of the seven, `done` included, is a bare `<div className="node done">{n}</div>` holding its numeral, never a checkmark. It is also load-bearing rather than cosmetic. `progress-chain.test.tsx`'s "reads left to right, unlike the journey which climbs" reads a rendered unit's own ordinal out of the chain's first list item as its proof of read order — the fixture's first node is `done` — and a done node with no numeral in the DOM at all would leave that assertion nothing to find. Swapping the numeral for a check on `done` was tried and reverted for exactly this reason: `screen.getAllByRole('listitem')` still returns the node's own `<li>` (its `aria-label` is unaffected by what its `aria-hidden` child renders), but `within(items[0]!).getByText('1')` then throws, unable to find any element with that text.

A connector is solid (`bg-primary`) when the node — or, for the two connectors touching the caps, the nearest real node — to its left is `done`, and dashed (`border-dashed border-secondary`) otherwise. This, too, is read off `GradesScreen`'s actual markup rather than inferred from `.progress-chain`'s CSS alone: every `.ln` between two `done` nodes there is solid, and so is the one connector leading directly out of the last `done` node into the `current` one — progress reads as having reached the learner's current position, not stopping one node short of it — while every connector after that, including the one running into the summit cap, is dashed. The two cap connectors extend the same left-node rule to the two ends of the chain: solid out of the start flag only if the first unit is already `done`, solid into the summit only if the last one is. The design's third connector variant, `.ln.dim` — a solid, pale fill distinct from both the plain solid rule and the dashed one — is not reproduced; nothing in `GradesScreen`'s own markup ever reaches for it either, so there is no real instance of it to match. `border-secondary` reproduces the dashed rule's literal `border-top: 2px dashed var(--olive-pale)` the same way `ScoreRing`'s default border does below: `--secondary` (`#8EDAB7`) is the exact hex of `--olive-mint`, but it is the token `.dark` redefines, so a segment ahead of an unfinished unit does not stay a brand-fixed pale mint on a card that has gone dark.

`ScoreRing`'s dashed border makes the same kind of substitution, for the same reason, on both tones. `tone="default"` is `border: 3px dashed var(--olive-pale)` in the design; `--olive-pale` (`#E6F5EE`) and this codebase's semantic `--accent` share the exact same light-mode hex, so the substitution changes nothing today, but `--accent` is the token `.dark` redefines (`#1E2E27`) while `--olive-pale` carries no `.dark` value of its own and would stay a pale mint ring forever on a card that has gone dark around it — the same reasoning `course-journey.tsx` already applies to its `available` node's own border. `tone="yellow"` is `border-color: var(--accent-yellow)` in the design; `--pill-yellow` is the exact same colour, brand-fixed and self-contained rather than composited over a surface that moves, the same audited replacement `current`'s node already reaches for in both components. The ring's label pill uses `bg-accent-navy` with literal `text-white` rather than a `--*-foreground` token pair, reproducing the design's own `color: #fff` directly: `--accent-navy` (`#011948`) is close enough to black that white against it measures roughly 17:1, computed the same way `theme.contrast.test.ts` computes every other pair in this codebase, far past the 4.5:1 AA floor with no ambiguity for a token swap to resolve. It is not added to that suite's `TEXT_PAIRS` list, the same precedent `video-stage.tsx`'s own `bg-video-frame text-white` already sets for a literal white on a fixed near-black surface — that list exists for pairs close enough to a floor that a later hex change could silently cross it, which a margin this wide makes moot.

`ProgressChain`'s progress pill reuses `Badge`'s `grey` variant (`bg-pill-grey text-pill-grey-foreground`), matching the design's own literal `<span className="pill pill-grey">Course progress: 70%</span>` rather than inventing a new pairing. Neither component reaches for any of this app's `--radius-xs` through `--radius-xl` ladder at all: every radius either component uses is a full circle (the 76px ring, the 32px node, both `rounded-full`/50%) or a full pill (`Badge`'s own `rounded-full`), and neither is a rung on that stepped ladder to mismatch by reading across it — the "match by pixel value, not token name" rule this codebase enforces elsewhere has nothing to apply to here, because there is no design `--r-*` value being reproduced at either size.

**Why it is this way:** Every assertion behind this pair of components was watched failing before it counted, including the `it.each` fill test as first written — and that first version was itself caught by a mutation, not merely inspected. Its original assertion, `container.querySelector('.bg-primary')` against the whole rendered tree, was meant to prove a `done` node fills `bg-primary`, but a `done` node's own leading and trailing connectors are *also* `bg-primary` (a connector is solid exactly when the node it touches is done), so a container-wide query finds a real element and passes regardless of what the node itself renders. Breaking `NODE_STYLE.done` to `bg-destructive text-white` and rerunning `progress-chain.test.tsx` confirmed it: `9 passed (9)`, no failure at all, the exact false-pass this codebase's own documentation elsewhere warns is possible. The assertion was rewritten to scope to the node's own `<li>` — `screen.getByRole('listitem').querySelector(...)`, since connectors are `aria-hidden` and excluded from that query — and the same mutation now fails correctly: `1 failed | 8 passed (9)`, isolated to "fills a done node from an audited pair" alone. Reverting the mutation returned the file to `9 passed (9)`.

Every other assertion in both files was checked the same way, one mutation at a time, each reverted before the next. `STATE_LABEL.current` renamed from `'In progress'` to `'Ongoing'` gave `1 failed | 8 passed (9)`, isolated to "lists one item per unit, naming each unit and its state." Dropping `aria-hidden="true"` from `Connector` — so the four connector `<li>`s become accessible list items too — gave `7 failed | 2 passed (9)`, correctly widening past the item-count test into every other assertion that depends on there being exactly three real nodes. Rendering `nodes` reversed, the journey's own approach, gave `2 failed | 7 passed (9)`: "reads left to right, unlike the journey which climbs" (its whole reason for existing) and, as a genuine second effect rather than a coincidence, "draws a connector solid behind a done unit and dashed ahead of an unfinished one" — reversing the array also reverses which end the solid segment starts from. Hardcoding the progress pill's text to always read `0%` gave `1 failed | 8 passed (9)`, isolated to "shows the course progress it was given." The `current`, `available`, and `locked` fills were each broken to `bg-destructive text-white` in turn, each isolating to its own `it.each` case, `1 failed | 8 passed (9)` every time — none of them shares a connector's colour the way `done` does, so the container-wide version of this test (before the rewrite above) was already sound for these three; only `done` needed the fix. The connector rule itself was broken two ways: forcing `solid` to always be `true`, and reading it off the node to the *right* of a connector instead of the left; both gave `1 failed | 8 passed (9)`, isolated to the connector test in both cases. Finally, reverting `NODE_STYLE.done` to the design's own literal `bg-olive text-white` — the exact substitution the fill audit above exists to prevent — gave `2 failed | 7 passed (9)`, exactly "fills a done node from an audited pair" and "never reaches for --olive behind a numeral or a check," together, as it should.

`score-ring.test.tsx`'s four assertions were checked the same way. Removing `aria-label={label}` from the group failed all four tests at once (`4 failed (4)`), since `screen.getByRole('group', { name: ... })` can no longer find the element by name at all. Removing `{value}` from the rendered output gave `2 failed | 2 passed (4)`, isolated to the two tests that check the value's own text content, leaving the two border tests untouched. Breaking `TONE_BORDER.default` and `TONE_BORDER.yellow` in turn each gave `1 failed | 3 passed (4)`, isolated to its own tone's border test. Every mutation across both files was reverted immediately after its failure was recorded, and the full suite was returned to green before the next: `pnpm vitest run` reports `663 passed (663)` across 67 files, 13 of them these two files' own — 650 across 65 unrelated files, unmoved by any of this work.

**Deviation from the source design — the score ring's value keeps one font size:** the design's own two ring instances hand-tune the value's `font-size` per string — 18px for `"B+"`, 14px for `"In-progress"`, with the label's `margin-top` adjusted alongside it (4px and 6px respectively) — rather than deriving either from anything the component itself could read. `ScoreRing` takes a generic `value: string` with no signal for which of a course's several figures it is, and guessing a length threshold to swap sizes would be a fragile heuristic standing in for information this component does not have; it renders every value at 18px and lets a longer one wrap onto a second line inside the circle instead.

**Wiki page this feeds:** Design-System.md

## The week accordion and the gradebook screen: one shared disclosure root, and a table whose numbers come from the rule that actually paints them

**Audience:** Contributors touching the gradebook screen (`/grades`), or building another week-by-week or item-by-item table off `GradeWeekView`/`GradeItemView`.

**Public surface:** `GradeWeek` and `gradeWeekAccordionValue` (`src/components/olive/grades/grade-week.tsx`), the first taking `week: GradeWeekView`, the second `weekNumber: number`. `GradesPage` (`src/app/(learn)/grades/page.tsx`), consuming `getGradebook` and `defaultGradebookCourseId` from `src/server/queries/gradebook.ts`, and composing `GradeWeek` with the already-built `ScoreRing` and `ProgressChain`.

**What a reader must understand:** `GradeWeek` renders a single `AccordionItem` and nothing that owns disclosure state of its own — it is meant to sit inside a caller-provided, shared `Accordion type="multiple"` root, the one `GradesPage` stands up around its whole week list. A private `Accordion` per week was the first version of this component, and it rendered correctly, but broke keyboard navigation: Radix's roving tabindex — the ARIA APG accordion pattern's `ArrowUp`/`ArrowDown`/`Home`/`End` behaviour across a set of headers — only works within one shared root. Five private roots left every week's trigger reachable only by `Tab`, with the arrow keys and `Home`/`End` doing nothing at all, confirmed in a real Chromium session with Playwright (`e2e/grades.spec.ts`) rather than assumed from reading Radix's docs — a jsdom unit test cannot tell the two architectures apart, since nothing in `@testing-library/react` exercises Radix's own keyboard wiring. `gradeWeekAccordionValue(weekNumber)` is exported so `GradesPage` can build the shared root's `defaultValue` and so `grade-week.test.tsx` can stand up the minimal version of that same root around the component in isolation — required regardless of the keyboard question, since Radix's `AccordionItem` throws outside an `Accordion` ancestor. A pending week (`percent: null`, `isPassing: null`) shows an em-dash where its percentage would be and carries no pass badge at all — `WeekVerdict` returns `null` rather than a placeholder third state — and a pending item (`points: null`) shows the literal string `"Not yet graded"` in its Grade cell rather than `0`, with an em-dash in Percentage, Status, and Feedback; Range and Weightage stay populated regardless, since `GradeItemView` never nulls either field.

Every number on the container and the table is taken from the specific design rule that draws it, not from a neighbouring token of the same name. `.grade-week`'s radius is the design's `var(--r-lg)`, 16px on its own ladder; this app's re-derived ladder names that same 16px `rounded-md`, not its own `rounded-lg` (20px) — the identical re-derivation `LessonCard` and `NotificationRow` already carry out for the same token. `.grade-table`'s radius is a literal `10px`, not one of the design's own `--r-*` tokens, and 10px lands on no step of this app's ladder (8, 12, 16, 20, 24) — written as `rounded-[10px]`, an arbitrary value rather than rounded to whichever step sits nearest, the same choice `ContinueStrip` and `CourseListRow` already make for their own off-ladder literals. Every spacing figure that does land on this app's own 4px scale exactly — the container's `12px 18px` padding, the trigger's `10px` gap, the right-hand cluster's `14px` gap, the table's `10px` top margin, cell padding of `10px 8px` widened to `14px` on a row's first and last cell — is written as the matching Tailwind step (`py-3`, `px-[18px]`, `gap-2.5`, `gap-3.5`, `mt-2.5`, `py-2.5 px-2`, `first:pl-3.5 last:pr-3.5`) rather than an arbitrary value, since Tailwind's own scale already lands on all of them. The shared root's own default per-item bottom border (`border-b border-border`, cancelled only on the last item by `AccordionItem`'s own `last:border-b-0`) is cancelled unconditionally instead, `border-b-0` on every `GradeWeek`: `.grade-week` is an independently rounded, gapped card in the design, not a seam in one connected list, so every item needs the cancellation the shared primitive's own default only gives the final one.

Colour substitutions follow the same per-rule discipline rather than a blanket rule of thumb, and the week header's own verdict word is where that discipline mattered most. `.grade-table .badge-pass`'s green text rule is scoped to `.grade-table` in the design's own CSS — the item rows — and the week header's own `.badge-pass` sits inside `.right`, outside `.grade-table` entirely, so it never matches that selector and inherits `.right`'s own plain `color: var(--ink)` instead. Reading the cascade by selector alone rather than by rule name is what this entry's own first pass over this file got wrong: it painted the word `text-primary`/`text-destructive`, the same pairing `ScoreRing` and `ProgressChain` use for their own fills, without checking that either token clears the 4.5:1 text floor on this component's own two backgrounds. It does not: measured directly, `--primary` is 4.31:1 on `--muted` and 3.63:1 on `--border`, `--destructive` is 3.94:1 on `--border` — every one under AA, and week 3 opens by default, so the worst of those painted on first load. The word is `text-foreground` now, both because that is what the design's own cascade actually resolves to and because `--foreground` clears AA on both backgrounds by a wide margin (15.83:1 and 13.32:1 in the light theme). The circle behind the check or cross still fills `--primary`/`--destructive`: a filled icon is a non-text UI indicator under WCAG 1.4.11, which needs only 3:1, and both tokens clear that against both backgrounds — audited directly in `theme.contrast.test.ts`'s new "grade week verdict badge" block rather than left to drift. `--border` appears in that file's `TEXT_PAIRS` list for the first time here too: everywhere else in this codebase it is only ever a 1px hairline, which is why `theme.css`'s own comment says WCAG 1.4.11 doesn't apply to it, but `GradeWeek`'s open state paints it as a full container background with real text sitting on it, which does need the ordinary 4.5:1 floor. The rest of the substitutions are unchanged from the first pass: `.grade-week`'s real background pair is not its own plain `#ECEFF3` — `GradesScreen`'s actual markup overrides it inline, `#DDE2E8` open and `var(--bg-panel-2)` closed — and neither literal has an exact token: `#DDE2E8` is closest to `--border`, `#F4F6F8` is closest to `--muted`. The header row's `--bg-panel` (`#F6F8FA`) matches `--muted` exactly, no approximation needed. `--ink` (`#1C1C28`) and `--ink-mid` (`#555770`) match `--foreground` and `--muted-foreground` exactly; `--ink-soft` (`#333333`) has no exact match and is mapped to `text-foreground`, the same choice `ActivityFeed` already makes for the identical design token on its own body text; `--line-soft`, the design's row-divider colour, has no token at all and is left to `TableRow`'s own default `border-border`.

One choice departs from what the design's own markup literally repeats: an item row's own verdict paints only the coloured check-or-cross chip, with the word carried in `aria-label` rather than a second visible "Passed"/"Not passed" — see the deviation below. This is load-bearing, not stylistic: `week()`'s default item stays `isPassing: true` even in the test that overrides only the week's own verdict to `null`, so an item badge that repeated the word "Passed" would fail "gives a pending week no pass badge at all" outright. The item table's own Percentage column rounds to a whole percent exactly the way the trigger does — no deviation there. An earlier version kept one decimal place there specifically to dodge a different collision, between the week header's rounded 95% and a same-valued item's own 95%, both present in `grade-week.test.tsx`'s original default fixture; the fixture was the wrong thing to route around, and was changed instead — the default item now scores 36/40 (90%), a value nothing else on the same render coincides with, so the table can go back to matching the design's own pre-rounded whole-percent format without reopening the ambiguity that motivated the detour.

**Why it is this way:** `grade-week.test.tsx` grew from five assertions to seven, both to close real gaps and to pin the fix above; every one, old and new, was watched failing against a targeted mutation, each reverted before the next ran. The five original mutations reconfirmed cleanly after the shared-root rewrite: renaming the trigger's week label to the bare word `"Week"` gives `1 failed | 6 passed (7)`, isolated to "names the week and rounds its percentage for display"; dropping `Math.round` from the trigger's percentage instead gives the same count, isolated to that test's other assertion; renaming the `Grade item` column to `Item` gives `1 failed | 6 passed (7)`, isolated to "renders a real table with a header row"; swapping the name cell's `item.name` for `item.categoryName` gives the same count on that test's other assertion; changing the pending Grade cell from `'Not yet graded'` to `0` gives `1 failed | 6 passed (7)`, isolated to "shows an ungraded item as pending rather than as a zero"; changing the pending item's em-dash Percentage to the literal `'0%'` gives the same isolated failure on that test's other assertion; removing `WeekVerdict`'s `isPassing === null` guard gives `1 failed | 6 passed (7)` isolated to "gives a pending week no pass badge at all," and loosening the word's own ternary to `isPassing !== false ? 'Passed' : 'Not passed'` (guard still removed) flips which half of that same test fails, confirming both halves are independently load-bearing; hardcoding the badge word to always read `'Passed'` gives `1 failed | 6 passed (7)`, isolated to "labels a failing week."

A sixth test, "shows a graded item its own grade, range, percentage, status, weightage, and feedback, in column order," closes a real coverage gap: nothing before it asserted a graded item's own Grade, Status, Range, Weightage, or Feedback cell at all, and it does so by reading every cell in DOM order and comparing the whole array — `screen.getByRole('cell', { name: X })` alone would have missed a positional swap, since that query only proves a cell with that text exists somewhere in the row, not where. Four mutations named exactly what this closes, each reverted after: making `ItemVerdict` return `null` unconditionally gives `1 failed | 6 passed (7)`, isolated to the new test, on its `getByLabelText('Passed')` assertion. Swapping the Range and Weightage cells' own content (not merely their position — a pure `<TableCell>` reorder passes the row's own accessible-name-based queries unchanged, since neither cares which column a matching cell sits in) gives the same isolated failure, on the ordered-array comparison, `'0 - 40'`/`'40%'` swapped in the received array. Hardcoding Feedback to the em-dash gives the same isolated failure, `'In-depth analysis'` replaced by `'—'` in the array. Rendering `item.pointsPossible` instead of `item.points` for a graded item gives the same isolated failure, `'36'` replaced by `'40'`. A seventh test, "keeps the week badge word in --foreground, not --primary or --destructive," pins the contrast fix directly: reverting the word's class back to the conditional `text-primary`/`text-destructive` pairing gives `1 failed | 6 passed (7)`, isolated to that test alone — nothing else in the file had ever asserted on that span's own class list, so this regression was provably invisible before this test existed.

The keyboard fix itself needed a real browser to prove, which is what `e2e/grades.spec.ts` is for: it focuses the first week's trigger, presses `ArrowDown`, and expects the second trigger focused, then `End` and `Home` for the last and first. Run against the fixed, shared-root code it passes (`1 passed`). Reverting `grade-week.tsx` and `page.tsx` to the original five-private-roots version and rerunning it fails exactly as predicted: `expect(locator).toBeFocused()` times out on the second trigger, logging `"unexpected value \"inactive\""` — `ArrowDown` did nothing, focus stayed on the first header. Restoring the shared-root version returns the spec to `1 passed`.

`theme.contrast.test.ts` grew by twelve assertions, both new pairs run in both themes: `['--foreground', '--muted']` and `['--foreground', '--border']` in `TEXT_PAIRS`, and a new "grade week verdict badge" block checking `--primary`/`--destructive` against `--muted` and `--border` at the 3:1 non-text floor. These protect the token *values* going forward, not this component's own classes — a future edit to `--primary`'s or `--border`'s hex that drops either pairing under its floor fails this suite even if `grade-week.tsx` itself never changes again. Confirmed by mutation: temporarily changing `--primary` in `theme.css` from `#178654` to `#E0E4E8` and running `theme.contrast.test.ts` gives `7 failed | 91 passed (98)` — the two new "grade week verdict badge" assertions for `--primary` (against `--muted` and against `--border`) fail as expected, alongside five pre-existing assertions that were already reading `--primary` for unrelated reasons: three from the focus indicator (one per surface in `SURFACES`), one from `--primary-foreground`/`--primary` in `TEXT_PAIRS`, and one from the notification row's unread ring. Restoring `--primary` returns the file to `98 passed (98)`.

`pnpm typecheck`, `pnpm lint`, and `pnpm vitest run` were all re-run clean after every revert above. The final run reports `682 passed (682)` across 68 files — `668` from the first pass over this task plus this round's `2` in `grade-week.test.tsx` (five to seven) and `12` in `theme.contrast.test.ts` (eighty-six to ninety-eight).

**Deviation from the source design — an item row's verdict carries no visible "Passed"/"Not passed":** `GradesScreen`'s own markup repeats that word — via `it.status`, always `"Passed"` in the mock — once per graded row, directly beside the identical word its own week header already shows once for the whole week. `GradeItemRow` paints the same coloured check-or-cross chip the design does but carries the word only in the chip's own `aria-label`, not as a second line of visible text: reproducing the repeat literally means a multi-item week states "Passed" as many times as it has items, indistinguishable at a glance or by screen reader from the week's own single verdict a few pixels above, and — provably, not just plausibly — `grade-week.test.tsx`'s own "gives a pending week no pass badge at all" fails against a literal reproduction, because its default item fixture stays `isPassing: true` even when the test overrides only the week's own verdict to pending.

**Wiki page this feeds:** Design-System.md

## The planner event card and the current-time marker: geometry it is handed, colours it does not invent

**Audience:** Contributors building the planner's hour grid around `PlannerEventCard`/`NowLine`, or anyone extending `PlannerEvent` (`src/server/queries/planner.ts`) with a field either component should start reading.

**Public surface:** `PlannerEventCard` (`src/components/olive/planner/event-card.tsx`), taking `event: PlannerEvent`. `NowLine` (`src/components/olive/planner/now-line.tsx`), taking `topPx: number` and `timeLabel: string`.

**What a reader must understand:** `PlannerEventCard` performs exactly one piece of arithmetic — turning `event.column`/`event.columnCount` into `left: ${(column / columnCount) * 100}%` and `width: ${100 / columnCount}%` — everything else it paints (`top`, `height`, every label) is handed to it verbatim by `getPlanner`/`layoutDayEvents`. The design's own `.event` rule places a single lane with a fixed `left: 52px; right: 10px` relative to the whole day column; that is a different job — positioning one event's lane inside the grid — done by whatever renders the hour grid around this card, not by the card itself, which only ever divides its own lane among the events sharing it.

Every kind gets one of `Badge`'s already-audited variants, never a raw token: `lecture` → `blue` (`--pill-blue`), `lab` → `green` (`--primary`), `exam` → `red` (`--destructive`), `assignment-due` → `yellow` (`--pill-yellow`). The card's `aria-label` — `` `${timeLabel}, ${kindLabel}, ${title}, ${courseCode}` `` — restates the same four facts the card already paints as visible text, in reading order, rather than leaving the accessible name to the browser's default every-descendant computation.

`NowLine` renders one row — a pill carrying the time, a dot, and a dashed rule — positioned by the single `topPx` `deriveNowLine` computes, and is never `aria-hidden`: the label it carries is the only place the current time is drawn anywhere on the screen, unlike every other pixel of the marker, which is decoration a screen reader has no reason to reach.

Radius is `rounded-md` (16px) for both the design's `.event { border-radius: var(--r-lg) }` and this app's own re-derived ladder: the design's own scale runs `--r-xs` 6, `--r-sm` 10, `--r-md` 12, `--r-lg` 16, `--r-xl` 20, and this app's is `rounded-xs` 8, `sm` 12, `md` 16, `lg` 20, `xl` 24 — the same re-derivation `LessonCard` and `GradeWeek` already carry out for the same token, offset one step past `xs` rather than matched by name. Every spacing figure that lands on this app's own 4px scale is written as the matching step, taken from `.event`/`.row1`/`.org`/`.now-line`, not a sibling component's rule: the card's `10px 14px` padding is `py-2.5 px-3.5`, `.row1`'s `8px` gap and `6px` bottom margin are `gap-2`/`mb-1.5`, `.org`'s `4px` top margin is `mt-1`; `.now-line`'s `8px` inset is `left-2 right-2`, its dot's `10px` square is `h-2.5 w-2.5`, and its label's `4px 10px` padding is `py-1 px-2.5`. That padding is not `.now-line .label`'s own `3px 8px` rule in `screens.css` — that class is declared but never attached to anything the mock renders, so it paints nothing. The number instead comes from the inline style on the mock's actual time-label `div` (`screens-more.jsx`), the element that really renders the time.

**Why it is this way:** Every colour substitution here is measured, not assumed — recomputed directly with the same sRGB-relative-luminance arithmetic `theme.contrast.test.ts` runs, immediately before this entry was written. The design's `.type-lecture` paints `--accent-blue` (`#3E7BFA`), 3.88:1 against white — under WCAG AA's 4.5:1 text floor, and the exact figure `theme.css`'s own comment on the token already records. `.type-lab` paints `--olive` (`#51B688`), 2.50:1 — the same figure `theme.css` records for the token generally. `Badge`'s `blue` variant (`--pill-blue`, `#0050A3`) measures 7.85:1 against white; its `green` variant (`--primary`, `#178654`) measures 4.59:1, matching `--primary-foreground`/`--primary`'s existing `TEXT_PAIRS` entry. Both already clear AA before this component exists — `theme.contrast.test.ts` asserts both pairs in both themes, so a future edit to either hex that drops it under 4.5:1 fails that suite regardless of whether this file changes again.

`.now-line`'s three elements are `--accent-red` (`#E73D3E`) in the design, 4.09:1 against white — also under the 4.5:1 text floor the pill's own time label needs, and `theme.css`'s own comment on `--destructive` states exactly why the two tokens differ: "`--destructive` carries text, so it is a shade deeper than the raw `--accent-red`, which stays for dots, rails, and badges without text." `--destructive`/`--destructive-foreground` measures 4.98:1 in the light theme and 5.68:1 in dark — both recomputed directly, both already covered by `TEXT_PAIRS`' own `['--destructive-foreground', '--destructive']` entry in both themes.

Both components were checked by mutation, one change at a time, each reverted and diffed back to a saved-known-good copy before the next — the diff after every revert below is empty. This list is what was tried, not a claim that nothing else could slip past these tests; a mutation nobody thought to write proves nothing either way.

Two of the mutations below exposed a real gap in the fixtures, not just in the component. The two original width tests put `column: 0, columnCount: 1` and `column: 1, columnCount: 2` — in both, `columnCount` is exactly `column + 1`, so `width` (`100 / columnCount`) lands on the same number `left` (`column / columnCount * 100`) already produced by a different computation, from a different field. `width: 100 - left` — reusing the left percentage instead of computing width independently — and hardcoding both values off a `column === 0` ternary that never reads `columnCount` at all each reproduce both original tests' expected numbers exactly: run against the full suite, each leaves both of those tests green, confirmed directly below. Neither is caught until a third fixture exists where an interior column — neither first nor last — carries its own `columnCount`: column 2 of 4, where `left` (50%) and `width` (25%) come from genuinely different arithmetic and neither wrong formula produces either number.

| Mutation                                                                                                 | Result                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `left` hardcoded to a constant `'0%'`                                                                    | `2 failed \| 13 passed (15)` — both "takes half the width and shifts right when one event collides" and "computes left and width independently for an interior column" catch it                                                                                                             |
| `topPx`/`heightPx` swapped in the style object                                                           | `1 failed \| 14 passed (15)` — isolated to "positions itself from the geometry it is given"                                                                                                                                                                                                 |
| `aria-label` built from raw `kind` instead of `kindLabel`                                                | `1 failed \| 14 passed (15)` — isolated to "is a link carrying the time, the kind, and the title in its name"                                                                                                                                                                               |
| `href` hardcoded, ignoring `event.href`                                                                  | `1 failed \| 14 passed (15)` — isolated to the same test's `href` assertion                                                                                                                                                                                                                 |
| `width` computed as `100 - left`, reusing the left percentage instead of independent arithmetic          | `1 failed \| 14 passed (15)` — isolated to "computes left and width independently for an interior column"; both original width tests stay green                                                                                                                                             |
| Both `left` and `width` hardcoded from a `column === 0` ternary, `columnCount` never read                | `1 failed \| 14 passed (15)` — isolated to the same test; both original width tests stay green here too                                                                                                                                                                                     |
| `KIND_BADGE_VARIANT` shuffled (`lecture`↔`exam`)                                                         | `2 failed \| 13 passed (15)` — isolated to exactly the two shuffled kinds' own colour-pair tests                                                                                                                                                                                            |
| Time badge painted `variant="default"` instead of `"dark"`                                               | `1 failed \| 14 passed (15)` — isolated to "paints the time on the dark pill"                                                                                                                                                                                                               |
| Visible title node removed, `aria-label` left untouched                                                  | `1 failed \| 14 passed (15)` — isolated to "shows the title and course code as visible text, not only inside the link name"; every `toHaveAccessibleName` assertion stayed green, confirming that test alone cannot catch a title painted nowhere but the attribute                         |
| `lab` kind badge painted a raw `bg-olive` span instead of `Badge`'s `green` variant                      | `2 failed \| 13 passed (15)` — both "never paints a kind badge with --olive behind white" and "paints the lab badge in its audited pair" caught it independently, confirming the two are real, non-overlapping coverage rather than one assertion doing the other's job                     |
| `NowLine`: `top` hardcoded to `0`                                                                        | `1 failed \| 3 passed (4)` — isolated to "sits where it is told"                                                                                                                                                                                                                            |
| `NowLine`: `timeLabel` not rendered, static placeholder shown instead                                    | `1 failed \| 3 passed (4)` — isolated to "announces the current time"                                                                                                                                                                                                                       |
| `NowLine`: every `bg-destructive`/`border-destructive` replaced with `bg-accent-red`/`border-accent-red` | `1 failed \| 3 passed (4)` — isolated to "never paints the time label on --accent-red"                                                                                                                                                                                                      |
| `NowLine`: `aria-hidden="true"` added to the root                                                        | `1 failed \| 3 passed (4)` — isolated to "exposes the time to the accessibility tree"; "announces the current time" stayed green throughout, since `getByText` does not filter on `aria-hidden` — confirming that test alone cannot catch the marker being hidden from assistive technology |

`pnpm typecheck` and `pnpm lint` were clean throughout. The full suite after every mutation above was reverted: `pnpm vitest run` — `701 passed (701)` across 70 files.

**Deviation from the source design — kind-badge colours are `Badge`'s audited pairs, not the design's literal `.type-pill` backgrounds:** covered in full above (`.type-lecture`'s `--accent-blue` and `.type-lab`'s `--olive` both fail AA as text; `Badge`'s `blue`/`green`/`red`/`yellow` variants replace them).

**Deviation from the source design — the course-code line reads `--muted-foreground-subtle`, not `--ink-faint`:** `.event .org` paints `var(--ink-faint)` (`#8F90A6`, 3.13:1 against white — under AA). This app's own third ink tier already replaces `--ink-faint` everywhere it would carry text, at `--muted-foreground-subtle` (`#707081`, 4.86:1 on white/`--card`) — the same substitution `theme.css`'s own comment on the token describes and `CourseListRow`'s `UnitState` already relies on; this is simply the first place the planner reaches for it.

**Deviation from the source design — the now-line's pill, dot, and rule are `--destructive`, not `--accent-red`:** `.now-line .label`/`.ln`/`.dot` all paint `var(--accent-red)` in the design. Only the pill carries text; `--accent-red` measures 4.09:1 against white, under the 4.5:1 AA text floor, and `theme.css`'s own comment on `--destructive` names this exact split ("`--destructive` carries text ... `--accent-red` ... stays for dots, rails, and badges without text"). All three elements are painted `--destructive` instead, for one consistent marker rather than a pill in one red and a dot in another.

**Deviation from the source design — `NowLine` folds the time label into the one row `.now-line` describes:** the source mock (`screens-more.jsx`) never actually nests a label inside `.now-line` — it renders `.now-line` with only a dot and a line, and draws the time as a second, independently absolutely-positioned element outside it (`left: -20`, overlapping the hour gutter). `NowLine`'s own contract takes a single `topPx` for the whole marker, so there is nowhere for a second, separately-positioned element to go; the label is folded into the same row instead, matching what `.now-line .label`'s own CSS rule (background, radius, padding, all still present in the stylesheet) describes even though the mock's markup never actually reaches for it. The 8px gap this introduces between the pill and the dot (`mr-2`) has no design rule to take a number from, since the mock never placed the label here to begin with; it reuses `.now-line`'s own `left: 8px; right: 8px` inset value rather than inventing an unrelated figure.

**Deviation from the source design — no per-event resource icon:** the mock's `.event .row1 .right-i` renders a small filled circle with an icon (`e.icon`, defaulting to `"doc"|"video"|...`) per event. `PlannerEvent` (`src/server/queries/planner.ts`) carries no field distinct from `kind` that could select one — reproducing it would mean guessing an icon from a fact this component does not have, the same problem `CourseListRow`'s own missing "Ungraded" pill entry describes for a different field. Not reproduced; a data-shape gap for whoever extends `getPlanner`'s return type next, not a rendering choice made here.

**Wiki page this feeds:** Design-System.md

## The day and week grids: an inset every absolutely-positioned child states for itself, and a week built from the day's own geometry

**Audience:** Contributors building the planner page that will host these two grids, or anyone touching `PlannerView`'s `hours`/`gridHeightPx`/`nowLine` fields that both read.

**Public surface:** `PlannerDayGrid` and `PlannerWeekGrid` (`src/components/olive/planner/day-grid.tsx`, `week-grid.tsx`), each taking `view: PlannerView`. Consumes `PlannerEventCard`/`NowLine` (`src/components/olive/planner/event-card.tsx`, `now-line.tsx`) and `Card` (`src/components/ui/card.tsx`).

**What a reader must understand:** Both grids place every child — hour labels, event cards, the now-line — by explicit pixel or percentage offsets, never by relying on a parent's own CSS `padding` to indent them. That is not a style preference; it is the one piece of CSS this pair had to get right before anything else could line up. An absolutely-positioned descendant's containing block is its nearest positioned ancestor's _padding box_, so `top`/`left`/`right`/`bottom` on that descendant are measured from the padding box's own edge — the edge the padding starts from, not the edge it indents content to. A parent's `padding-left: 52px` does nothing to an absolutely-positioned child's `left: 0`; the two coexist on the same box only for a normal-flow child, and every child either grid renders is absolutely positioned. `data-day-events` still carries the design's own `.day-events` padding (`6px 8px 16px 52px`, `screens.css`) verbatim, but that is fidelity to the source rule, not something either grid leans on: the hour gutter (`left: 4, width: 44`, matching `.hour`) and the event lane (`left: 52, right: 10, top: 0, bottom: 0`, matching `.event`) each restate their own inset instead.

`PlannerDayGrid`'s event lane is a second absolutely-positioned box nested inside `data-day-events`, `top: 0` rather than the container's own `6`/`16` padding — nothing pins an event's `topPx` to the padding box's padding-top, and `PlannerEvent.topPx` already carries `layoutDayEvents`' own half-gap offset (5px on this grid's 10px gap: `day-grid.test.tsx`'s own fixture pairs an hour at `topPx: 80` with an event starting on that hour at `topPx: 85`). Every `PlannerEventCard` inside the lane divides _its_ width, not the day column's, which is what makes the lane's fixed-pixel inset and the card's percentage split agree. `NowLine` is not inside the lane — it renders its own `left-2 right-2` (8px each side) as the lane's sibling, spanning past the hour gutter the way `.now-line` does in the design.

`PlannerWeekGrid` needs no such lane. Its hour gutter is a whole `60px` grid track to itself (`gridTemplateColumns: '60px repeat(5, 1fr)'`, `screens-more.jsx`'s own `WeekView`), so a day column's full width is already clear of any label and a `PlannerEventCard`'s percentages can divide it directly. The grid is two rows of six children in DOM order — a blank corner, five day headers, the hour gutter's own box, then five day-event boxes — which is what lets one set of column tracks serve the gutter and all five days at once. `data-week-day-header` and `data-week-day-events`, both keyed on a day's own `dateIso`, are the hook a reader (or a test) uses to confirm a given day's label, date, and events actually belong to each other, since the header row and the event row are siblings, not nested. Neither attribute is read by any production code — they exist for this file's own tests — but they are a contract from here on: a `dateIso`-keyed attribute, not an index, is what any future test (or, if one is ever added, any script driving this grid) should reach for, and changing what they're keyed on is a breaking change for whatever comes to depend on them. That key is deliberately not the same thing as _position_ — see the mutation table below for what a keyed lookup alone cannot catch, and the paragraph after it for how that gap was closed.

A day column here can be under 200px wide, well short of the roughly 800px-plus lane `PlannerDayGrid` gives every event — and `PlannerEventCard`'s own badge row (`event-card.tsx`) was never built against a column that narrow. Its two badges sit in a plain `flex items-center gap-2` row with no `flex-wrap`, no `min-w-0`, and — until this was found — no `overflow-hidden` on the card itself. Squeezed into half of a roughly 150px week column, the second badge's own pill can lay out wider than the space left for it; with nothing on the card to clip that overflow, the pill paints past the card's own right edge and, since a `columnCount: 2` card's right edge already sits flush against its day column's own right edge, past the column too — a visible fragment of the neighbouring day's own colour bleeding into its box. Confirmed directly, not inferred: rendered in a real browser at week-grid column widths with a two-column event on one day, a tight screenshot crop straddling the card's own measured edge shows the badge's blue pill and white "L" of "Lecture" cut off mid-glyph with nothing past that line before the fix, and the identical crop after adding `overflow-hidden` to the card's own class list shows the same cut landing exactly at the card's edge, nothing beyond it. `PlannerEventCard`'s own bounding rect was never the question — it already stopped at its column edge before this fix, in both the wide day-grid lane and the narrow week-grid one, because it was always sized by its own percentage `left`/`width`. What escaped was a _descendant's_ laid-out box, which a parent's own rect says nothing about: `getBoundingClientRect()` on the badge itself reported its true, unclipped position throughout, before and after the fix — measuring the card's box was never sufficient proof of what the reader actually sees painted on screen, and confirming actual containment took a pixel-level screenshot at the card's own edge, not a rect comparison. `event-card.test.tsx` covers the mechanism (`overflow-hidden` present on the rendered card) rather than a real layout measurement, since `jsdom` computes no layout at all — every element's `getBoundingClientRect()` there is degenerate — so the browser-level check above is what the class-presence assertion stands in for.

The diagonal hatch is `PlannerDayGrid`-only, painted from `--planner-stripe` as an inline `style.backgroundImage` — `repeating-linear-gradient(135deg, var(--planner-stripe) 0, var(--planner-stripe) 1px, transparent 1px, transparent 11px)`, `.day-events`'s own rule with the literal swapped for the token — never as a Tailwind `bg-[...]` class. `cn()` is `twMerge(clsx(...))`, and `background` is a shorthand: a class built from it resets `background-color` to its initial value even when `twMerge` keeps both classes rather than dropping one. `data-day-events` paints no `background-color` of its own for exactly that reason, so the `Card` underneath supplies it and the hatch sits on top, not in place of it — confirmed by rendering the pair and reading the actual computed styles rather than the source: `getComputedStyle` on `[data-day-events]` reports `background-color: rgba(0, 0, 0, 0)` and the resolved gradient as `background-image`, while the ancestor `[data-slot="card"]` keeps its full class list (`rounded-lg bg-card p-5 text-card-foreground shadow-card-lg`) and its own opaque `background-color` intact underneath.

**Why it is this way:** `--planner-stripe` has never been painted before this pair existed. Rendered at full size in both themes and re-cropped at 2x zoom over a clean stretch of grid, the hatch is visible in both — faint diagonal lines roughly 11px apart, more visible in the dark theme than the light one, which matches the token's own measured range: recomputed fresh immediately before this entry, the composited stripe measures 1.0602:1 against `--background`/`--card` and 1.0481:1 against `--muted` in the light theme, and 1.1493:1 / 1.1759:1 / 1.1887:1 against `--background`/`--card`/`--muted` in the dark theme — within a hundredth of the claimed 1.05–1.19:1 range at every point (`--muted` in light lands at 1.0481, just under the range's own stated floor), consistent with a mark meant to reinforce the grid rather than carry information on its own, per `theme.css`'s own comment on the token and the 1.4.11 reasoning above it. `--accent-blue-strong`, the hour gutter's colour in both grids, was independently recomputed the same way: 7.85:1 against `--background`/`--card` and 7.37:1 against `--muted` in light, 6.81:1 / 6.28:1 / 5.88:1 in dark — all far clear of AA, unlike the design's own `--accent-blue` (`#3E7BFA`), which measures 3.88:1 against white and fails the 4.5:1 text floor `.hour`/`WeekView`'s inline label both paint it against.

Every assertion in `day-grid.test.tsx`, `week-grid.test.tsx`, and the one added to `event-card.test.tsx` for the overflow fix was watched fail before it counted, one mutation at a time, each reverted before the next — `pnpm vitest run src/components/olive/planner` returned to `34 passed (34)` after every one below.

| Mutation                                                                                                                                                                            | Result                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Day grid: `dayHeading` swapped for `weekHeading` in the destructure                                                                                                                 | `1 failed \| 5 passed (6)` — isolated to "heads the grid with the day being viewed"                                                                                                                                     |
| Day grid: `hours.map` narrowed to `hours.slice(0, 1).map`                                                                                                                           | `1 failed \| 5 passed (6)` — isolated to "labels every hour it was given"                                                                                                                                               |
| Day grid: `height: gridHeightPx` replaced with `minHeight: gridHeightPx`                                                                                                            | `1 failed \| 5 passed (6)` — isolated to "is as tall as the grid it was given, not as tall as its contents"                                                                                                             |
| Day grid: now-line rendered unconditionally, with fallback values when `nowLine` is null                                                                                            | `1 failed \| 5 passed (6)` — isolated to "draws no now-line on a day that is not today"                                                                                                                                 |
| Day grid: empty-state condition inverted (`dayEvents.length === 0` → `dayEvents.length > 0`, branches unchanged)                                                                    | `4 failed \| 2 passed (6)` — the grid/message branches swap, so every test that expects the grid on a non-empty day, plus the empty-day message test itself, fails                                                      |
| Week grid: `weekHeading` swapped for `dayHeading` in the destructure                                                                                                                | `1 failed \| 5 passed (6)` — isolated to "heads the grid with the week being viewed"                                                                                                                                    |
| Week grid: every header's label and date hardcoded to `weekDays[0]` (the same day five times), keyed correctly by `dateIso`                                                         | `1 failed \| 5 passed (6)` — isolated to the pairing test; Tuesday's own header (`data-week-day-header="2026-05-19"`) reports "Mon"/"18"                                                                                |
| Week grid: each header's `dayLabel` read from `weekDays[(i + 1) % 5]` while its `dayOfMonth` stays correct                                                                          | `1 failed \| 5 passed (6)` — isolated to the same test; Monday's own header (`dateIso: '2026-05-18'`) reports "Tue" paired with "18"                                                                                    |
| Week grid: every day's events box rendered `weekDays[0].events` regardless of which day                                                                                             | `1 failed \| 5 passed (6)` — isolated to "places each day's events in that day's own column, not every column"                                                                                                          |
| Week grid: the now-line's `day.dateIso === view.dateIso` guard dropped, rendered in every day column                                                                                | `1 failed \| 5 passed (6)` — isolated to "draws the now-line only in the column for the day being viewed"                                                                                                               |
| Week grid: `isEmpty` computed with `weekDays.some(...)` instead of `weekDays.every(...)`                                                                                            | `3 failed \| 3 passed (6)` — the default fixture (some but not all days empty) now shows the empty-week message instead of the grid, failing every test that reads inside a day column                                  |
| Week grid: `weekDays` reversed (`[...weekDays].reverse()`) before both the header and event-column maps                                                                             | `1 failed \| 7 passed (8)` — isolated to "renders the five day columns left to right…"; every keyed lookup (pairing, placement, now-line) finds its column wherever it moved to and stays green                         |
| Week grid: each header's `dayLabel`/`dayOfMonth` reconstructed from array position (`['Mon', 'Tue', 'Wed', 'Thu', 'Fri'][i]`, `27 + i`), `day.dayLabel`/`day.dayOfMonth` never read | `2 failed \| 6 passed (8)` — the pairing test (Friday's `dayOfMonth` reads `31`, not `1`) and the adversarial position test (every label/date wrong) both fail; the order test and every event/now-line test stay green |
| Week grid: `day.events.map` narrowed to `day.events.slice(0, 1).map`                                                                                                                | `1 failed \| 7 passed (8)` — isolated to the placement test; Wednesday's second event ("Case Studies") goes missing, its first ("Foundations") still renders                                                            |
| `PlannerEventCard`: `overflow-hidden` removed from the card's class list                                                                                                            | `1 failed \| 15 passed (16)` — isolated to "clips its own content at its own edge…"                                                                                                                                     |

`pnpm typecheck` and `pnpm lint` were clean throughout, and `pnpm vitest run` — the full suite — reports `716 passed (716)` across 72 files (`701` across `70` before this pair existed; `713` after the grids first landed; `716` after the fixes above — two new `week-grid.test.tsx` cases and one new `event-card.test.tsx` case). This is the set of mutations that were tried and each caught something; it is not a claim that no other wrong implementation could pass these tests.

**Deviation from the source design — the week grid is built from continuous per-day geometry, not one event per fixed-hour cell:** `screens-more.jsx`'s own `WeekView` destructures `{ events }` as a prop and never once reads it: every cell it paints is hardcoded directly in JSX (`di === 1 && h === 9` for a Lecture, `di === 1 && h === 13` for a Lab, `di === 3 && h === 14` for an Exam), each dropped into a fixed `56px`-tall `(day, hour)` box with no `topPx`/`heightPx`/`column`/`columnCount` to position — there was never a real mapping from event data to this markup to stay faithful to. `PlannerWeekDay.events` carries exactly that geometry: `getPlanner` runs every weekday through the same `layoutDayEvents` the day view uses, on the same `DAY_WINDOW`, so each day's events already arrive positioned the way `PlannerDayGrid` places its own. Each day column is built the same way: a `position: relative` box, `gridHeightPx` tall, holding its events absolutely positioned by the geometry they already carry, rather than a grid of fixed-height per-hour boxes with nowhere to put a `topPx`, or a partial-hour overlap like `cal_psy101_6_2`'s 12:30–13:30 against `cal_psy101_6_extra`'s 13:00–14:30 — `src/fixtures/activity.ts`'s own comment names this pair as 2026-05-20's only collision, and the two never share a starting clock hour, so a scheme keyed on one would neither collide nor overlap them at all.

**Deviation from the source design — a day column is `bg-muted`, not the mock's flat `rgba(214,222,231,0.18)` or the day grid's own hatch:** `WeekView`'s per-hour cell paints a literal, undocumented rgba with no token of its own and no `.dark` value. Since a week column is a continuous box rather than fifty-six discrete cells, painting the day grid's own hatch across it as well was considered and rejected: a repeating diagonal pattern spanning five adjacent, gapped columns would read as one broken pattern crossing five boxes rather than five independent day cells, each identifiable on its own. `bg-muted` is the closest already-audited flat token to the mock's own pale value, with its own light/dark pairing already covered by `theme.contrast.test.ts` — no new colour decision for this component to own.

**Deviation from the source design — the week grid's hour labels nudge `+4`, not `WeekView`'s own inline `paddingTop: 6`:** the mock's per-row hour label sits inside its own grid row, whose `paddingTop: 6` has no equivalent once the row-per-hour layout is gone — there is no row for it to pad. `PlannerDayGrid`'s own hour label already solves the identical problem (a label text baseline sitting slightly below a raw pixel `top`) with a `+4` nudge; the week grid's hour label reuses that figure instead of inventing an unrelated third one.

**Wiki page this feeds:** Design-System.md

## The mini calendar, the filter chips, and the planner route: three URL-driven pieces sharing one query string

**Audience:** Contributors touching the planner screen, or anything else that needs a month calendar dotted from a learner's own events, or a set of links that filter a page without client state.

**Public surface:** `MiniCalendar` (`src/components/olive/planner/mini-calendar.tsx`), `PlannerFilters` (`src/components/olive/planner/planner-filters.tsx`), `src/app/(learn)/planner/page.tsx`. `plannerHref` (`src/lib/routes.ts`) and `normalizePlannerKind` (`src/server/queries/planner.ts`) are the two small additions the route and both components share.

**What a reader must understand:** This screen carries no client state at all — not even for which filter is active or which month the calendar shows. "Choosing" a filter, switching Day/Week, or moving the mini calendar's own highlighted day are all the same operation: navigating to `/planner` with a different `view`, `date`, or `kind`. `plannerHref({ view, date, kind })` builds that URL in exactly one place, always with all three parameters present, so the Day/Week toggle (built inline in `page.tsx`) and every `PlannerFilters` chip construct the identical query-string shape rather than two independently hand-rolled ones that could quietly drift apart. `getPlanner` (`src/server/queries/planner.ts`) already normalises `kind` down to `'all' | 'lecture' | 'lab' | 'exam'` internally, but `PlannerView` never had a reason to hand that resolved value back out — it had already consumed `kind` to build `dayEvents`/`weekDays` — so `normalizePlannerKind` is now exported from `planner.ts` and reused by the page rather than the page re-deriving "which chip is active" from `params.kind` with its own, second copy of the same filterable-kinds list.

`PlannerFilters` renders four links — All, Lectures, Labs, Exams — reading `FILTERABLE`'s own three real kinds plus `all`, never a fifth. The design's own filter row (`screens-more.jsx`'s `PlannerScreen`) renders six controls: a leading "Filters" chip that opens a menu nothing in this codebase builds, the four working ones, and a trailing "Assignments" chip with no `onClick` at all, not even in the mock — dead in the source itself, not merely unported. Both non-functional chips are left out; see the deviation below. The active chip carries `aria-current="true"` and paints `bg-primary text-primary-foreground`.

`MiniCalendar` composes `Calendar` (`src/components/ui/calendar.tsx`) entirely through its public props — `month`, `today`, `modifiers`, `modifiersClassNames`, `labels`, `classNames` — never by reaching past it into `react-day-picker` internals or by supplying a competing `components.Day` override. `Calendar` has no concept of a "selected day" distinct from "today"; the design's own `.mini-cal td.today, .mini-cal td.selected` rule paints both identically, so `MiniCalendar` reuses `today` to mean "the day this screen is currently showing" — the only date it is ever given is `dateIso` — rather than inventing a second, parallel highlight mechanism `Calendar` has no hook for. The dot on an event day is two independent things doing two independent jobs: `modifiersClassNames={{ hasEvent: <the CSS> }}` paints the visible 4px circle (`.mini-cal td.has-event::after` verbatim, as a Tailwind `after:` pseudo-element utility — the same `after:content-['']` idiom `sidebar-rail.tsx`'s own overhanging tab already uses), and a `labels.labelGridcell` override appends ", has an event scheduled" to the cell's own `aria-label` when `modifiers.hasEvent` is set. The two do not depend on each other: a screen reader announcing an event day reads the label regardless of whether the dot rendered, and the dot is decorative by design, `aria-hidden` in effect because nothing about it is exposed to the accessibility tree at all.

Reusing `Calendar`'s own `modifiersClassNames` prop rather than adding a new `data-<modifier>` consumer is what keeps `relative` (needed for the dot's `absolute` positioning) off every day cell that carries no event: `react-day-picker`'s `getClassNamesForModifiers` always keeps a cell's base `classNames[UI.Day]` as the first class in its list and only _pushes_ an active modifier's own class alongside it, never replacing the base — confirmed by reading `getClassNamesForModifiers.js` directly rather than assumed, the same way `Calendar`'s own `CalendarDay` was read before this file leaned on the `data-has-event` attribute it produces. A day without an event never gains `position: relative` it doesn't need, and this file never has to restate `Calendar`'s own `'text-xs rounded-xs'` to avoid silently dropping it — a real risk with `classNames`, which replaces per-key rather than merging, and is exactly why this file touches only `[UI.CaptionLabel]` there (the month/year caption's own 13px/700-weight/`--ink` styling, `.mini-cal .h`) and leaves `[UI.Day]` alone.

`MiniCalendar` carries `'use client'` — the one genuinely load-bearing finding in this pair, and one no test in this repository's own suite could have caught. `labels.labelGridcell` is a function value passed as a prop; a Server Component cannot hand a function down to a Client Component (`Calendar` already carries its own `'use client'`) because there is nothing meaningful to serialise across that boundary. `PlannerPage` renders `MiniCalendar` with no `'use client'` of its own, so without one here, Next.js fails the request at render time with "Functions cannot be passed directly to Client Components... {labelGridcell: function labelWithEvent}" — confirmed directly: this was the actual `next dev` error, reproduced with a headless Chromium hitting `/planner`, before `'use client'` was added, and gone after. `vitest`'s `jsdom` environment renders straight to React with no server/client split at all, so all six of `mini-calendar.test.tsx`'s own assertions passed throughout, on both sides of the fix — a component-level test suite cannot prove a route survives an actual server render, which is exactly the gap rendering `/planner` through a real `next dev` server closed here, and skipping that step would have shipped a route that 500s on every request.

The planner page itself is a thin composition: it awaits `searchParams`, calls `getPlanner`, computes `activeKind` via `normalizePlannerKind`, and renders a Day/Week toggle (two links, `aria-current="page"` on the active one, `plannerHref` for both hrefs), `PlannerFilters`, and a `1fr 280px` grid holding the day or week grid beside `MiniCalendar`. The design's own right-rail card beneath the calendar — "Placeholder widget for event details information" in the source — is not reproduced; see the deviation below.

**Why it is this way:** A page with no client state means every piece of "current selection" — the active filter, the active view, the highlighted calendar day — has to be reconstructed from the URL on every request, which is what makes `plannerHref` load-bearing rather than a convenience: two independent places building the same query string by hand is how one of them silently drops a parameter, and dropping `date` or `view` from a chip's own href is not a cosmetic bug — it teleports a reader who touched a filter back to today, or back to the day view, without their asking for either. That exact failure mode was confirmed by mutation, not assumed; see the table below.

Reusing `Calendar`'s own `today` prop for "the day being viewed," rather than adding a second, `MiniCalendar`-specific "selected day" concept, follows the same discipline `PlannerDayGrid`/`PlannerWeekGrid` already established for reusing existing geometry instead of inventing parallel machinery: `Calendar` already ships one audited, tested highlight mechanism (`bg-pill-blue`/`text-pill-blue-foreground`, confirmed AA in `calendar.test.tsx`), and the design's own CSS never distinguished a "selected" day from "today" in the first place, so there is no second visual language this component would even be reproducing.

**Deviation from the source design — the leading "Filters" chip and the trailing "Assignments" chip are both omitted:** the design's own `filters-row` renders six controls; only the four that filter to a real `CalendarEventKind` are reproduced. "Filters" opens a menu nothing in this codebase builds — the same reasoning that already dropped the dashboard's own non-functional "Filters" button (`dashboard/page.tsx`'s own comment). "Assignments" is not merely unbuilt, it is inert in the mock itself (`<button className="filter-chip">Assignments</button>`, no `role`, no `aria-selected`, no `onClick` — every other chip in the same row has all three), and `getPlanner`'s own `FILTERABLE` list has no `'assignment-due'` entry for it to filter by regardless.

**Deviation from the source design — the active filter chip paints `--primary`, not `--olive`:** `.filter-chip.active` in the design paints `background: var(--olive)` under white 12px semibold text. `--olive` (`#51B688`) measures 2.50:1 against white — `theme.css`'s own comment on `--primary` records this figure directly — under WCAG AA's 4.5:1 floor for normal-size text, which this label is. `bg-primary text-primary-foreground` replaces it, the same audited pair `Badge`'s `green` variant and `NotificationRow`'s "grade" circle already use for the identical reason.

**Deviation from the source design — the active Day/Week segment paints `--primary`, not `--olive-2`:** `.segmented button.active` paints `background: var(--olive-2)` (`#6C9D66`) under white 12px semibold text, a different token from the filter chips' own `--olive` but the same failure: recomputed fresh with the identical sRGB relative-luminance arithmetic `theme.contrast.test.ts` runs (linearize each channel, weight `0.2126/0.7152/0.0722`, `(lighter + 0.05) / (darker + 0.05)`), `--olive-2` against white measures 3.1568:1 — under the same 4.5:1 floor, and confirmed against the same formula's own `2.5010:1` for `--olive` against white as a sanity check that the arithmetic matches `theme.css`'s documented figure exactly. `bg-primary text-primary-foreground` replaces it here too, for the same reason and the same pair.

**Deviation from the source design — no month-navigation controls on the mini calendar:** the design's own `.mini-cal .h` carries previous/next month buttons (`MiniCalendar`'s own `useState` in `screens-more.jsx`, changing which month renders). This screen has no client state for either button to update — the same reason the filter chips are links rather than buttons, and the same reason the dashboard's own "Filters" button stays wired to nothing rather than removed. A button that changes nothing on click is worse than one that is not there at all, so `hideNavigation` is passed to `Calendar` instead of rendering two inert chevrons.

**Deviation from the source design — the right-rail event-details card is not reproduced:** the design's own card beneath the mini calendar reads, verbatim, "Placeholder widget for event details information" — the source names it a placeholder itself. Nothing in `PlannerView` describes a single "focused" event for such a card to describe, so there is no real data behind it to build.

Every assertion in `planner-filters.test.tsx`, `mini-calendar.test.tsx`, the page's own `planner.test.tsx`, and the three `normalizePlannerKind` cases added to `planner.test.ts` was watched fail before it counted, one mutation at a time, each reverted before the next.

| Mutation                                                                                                  | Result                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PlannerFilters`: `FILTERS` array reversed (Exams…All)                                                    | `2 failed \| 7 passed (9)` — the four-filters order test and the four-chip href test, the only two that read render order rather than looking a chip up by name                                                                                                                                                                        |
| `PlannerFilters`: `isActive` hardcoded `true`                                                             | `5 failed \| 4 passed (9)` — the active/inactive test plus all four `it.each` "marks only the %s chip active" cases                                                                                                                                                                                                                    |
| `PlannerFilters`: chip href's `date` replaced with a literal                                              | `2 failed \| 7 passed (9)` — "keeps the day and the view when the filter changes" (the Labs href) and the four-chip href test                                                                                                                                                                                                          |
| `PlannerFilters`: chip href's `view` hardcoded to `'day'`                                                 | `2 failed \| 7 passed (9)` — same two, from the other parameter                                                                                                                                                                                                                                                                        |
| `PlannerFilters`: the design's own "Filters" chip reproduced                                              | `1 failed \| 8 passed (9)` — isolated to "omits the design's Filters chip"                                                                                                                                                                                                                                                             |
| `PlannerFilters`: every chip's href `kind` reads `activeKind` instead of its own `filter.kind`            | `2 failed \| 7 passed (9)` — "keeps the day and the view when the filter changes" (activeKind `'all'` leaks into the Labs chip's own href) and the four-chip href test                                                                                                                                                                 |
| `PlannerFilters`: `aria-current` value changed from `'true'` to `'page'`                                  | `5 failed \| 4 passed (9)` — "marks the active filter for assistive technology, not only in colour" plus all four `it.each` cases, which all read the literal `'true'` string                                                                                                                                                          |
| `PlannerFilters`: active chip's fill swapped `bg-primary` → `bg-olive`                                    | Survived against the original 9 — no assertion read the chip's own class list. Added "paints the active chip with the audited `--primary` fill"; re-run: `1 failed \| 9 passed (10)`, isolated to the new test                                                                                                                         |
| `MiniCalendar`: `month` hardcoded to January 2026                                                         | `4 failed \| 1 passed (5)`                                                                                                                                                                                                                                                                                                             |
| `MiniCalendar`: `hasEvent` hardcoded to `[]`                                                              | `3 failed \| 2 passed (5)`                                                                                                                                                                                                                                                                                                             |
| `MiniCalendar`: `labelWithEvent` always appends the event text                                            | `1 failed \| 4 passed (5)` — isolated to "says nothing extra about a day with no event"                                                                                                                                                                                                                                                |
| `MiniCalendar`: `labelWithEvent` never appends it                                                         | `1 failed \| 4 passed (5)` — isolated to "gives an event day text..."                                                                                                                                                                                                                                                                  |
| `MiniCalendar`: `after:bg-olive` dropped from the dot's class string                                      | `1 failed \| 4 passed (5)` — isolated to "paints the dot itself..."                                                                                                                                                                                                                                                                    |
| `MiniCalendar`: `today={viewedDate}` removed                                                              | Survived against the original 5 — nothing checked the viewed day's own highlight. Added "marks the day being viewed with the same audited pair"; re-run: `1 failed \| 5 passed (6)`, isolated to the new test                                                                                                                          |
| `MiniCalendar`: `dateFromIso`'s `month - 1` changed to `month`                                            | `2 failed \| 4 passed (6)`                                                                                                                                                                                                                                                                                                             |
| `MiniCalendar`: `modifiers={{ hasEvent }}` changed to `modifiers={{ hasEvent: true }}` (every day dotted) | `3 failed \| 3 passed (6)` — both negative assertions in "…and no other day"/"paints the dot itself" catch day 15 wrongly gaining the marker; "says nothing extra about a day with no event" fails the same way                                                                                                                        |
| `page.tsx`: toggle links' href hardcoded (fixed date, `kind: 'all'`)                                      | `1 failed \| 5 passed (6)` — isolated to "carries the viewed date and the active filter on the toggle links"                                                                                                                                                                                                                           |
| `page.tsx`: toggle `isActive` computed as `toggle.view === 'day'`                                         | Survived against the original 6 — the default-view test alone can't tell "reads `view.view`" from "always marks Day active, since that's the default." Added "moves the toggle's own aria-current when the view actually switches" (`?view=week`); re-run: `1 failed \| 6 passed (7)`, isolated to the new test                        |
| `page.tsx`: day/week grid branch condition inverted (`view.view === 'week' ? Day : Week`)                 | `3 failed \| 4 passed (7)`                                                                                                                                                                                                                                                                                                             |
| `page.tsx`: `activeKind` hardcoded to `'all'`                                                             | `3 failed \| 4 passed (7)`                                                                                                                                                                                                                                                                                                             |
| `page.tsx`: `MiniCalendar`'s `eventDates` hardcoded to `[]`                                               | Survived against the original 7 — no test checked the mini calendar's own dots at the page level, only `MiniCalendar`'s own unit tests, which can't see a page wiring the wrong prop. Added "dots the mini calendar with getPlanner's own eventDates, not an empty prop"; re-run: `1 failed \| 7 passed (8)`, isolated to the new test |
| `planner.ts`: `normalizePlannerKind` weakened to `kind ?? 'all'` (drops the `FILTERABLE` check)           | `2 failed \| 20 passed (22)` — the new "falls back to all for an unrecognised kind" case and `getPlanner`'s own pre-existing "falls back to every kind when the filter is not one it knows"                                                                                                                                            |

Three of the mutations above — the active chip's fill, the mini calendar's "viewed day" highlight, and the page's `eventDates` wiring — are each caught by an assertion built for exactly that fact: `planner-filters.test.tsx` checks the active chip's own class list directly; `mini-calendar.test.tsx` checks the viewed day's own `bg-pill-blue`/`text-pill-blue-foreground` classes; `planner.test.tsx` checks the mini calendar's own `data-has-event` markers as the page itself renders them. `pnpm typecheck` and `pnpm lint` were clean throughout. The full suite — `pnpm vitest run` — reports `743 passed (743)` across 75 files (`716` across 72 before this entry's own files existed); every mutation above was reverted before the next ran, and the full suite was re-run clean after the last revert. This is the set of mutations that were tried and each one either failed loudly or led to a new assertion that then caught it — not a claim that no other wrong implementation could pass this suite.

**Wiki page this feeds:** Design-System.md

## Browser-only checks: axe scans and the geometry no unit test can see

**Audience:** Contributors touching the planner, gradebook, or notifications screens, or anyone adding an `e2e/` spec for a fourth one.

**Public surface:** `e2e/planner.spec.ts` and `e2e/notifications.spec.ts` (new); `e2e/grades.spec.ts` and `e2e/geometry.spec.ts` (extended). `ItemVerdict` in `src/components/olive/grades/grade-week.tsx` and `GradesPage` in `src/app/(learn)/grades/page.tsx` each carry a small fix this pair of files caught.

**What a reader must understand:** `pnpm vitest run`'s `743 passed (743)` covers the planner, gradebook, and notifications screens along with everything else in this codebase, and every one of those tests runs under `jsdom`, which resolves no CSS at all and models no server/client boundary. Three real defects on this work were invisible to that suite for exactly that reason: a two-up planner event's badge row painting past its own week-grid column (jsdom lays nothing out — there is no layout for a badge to escape); `MiniCalendar` handing a function prop across a server/client boundary jsdom does not model; and, found while writing this pair of files, two genuine accessibility violations no component test asserts against at all. Each is checked here instead.

`planner.spec.ts` scans `/planner` three ways — the default day view, `?view=week`, and `?kind=lab` as a filtered view — each in light and dark, six scans total. `grades.spec.ts` gains the same pattern for two courses: `/grades` (Donna's default, PSY101, marked and non-empty) and `/grades?course=crs_phy101` (no grade categories at all for her — `gradebook.test.ts`'s own "shows an em-dash for a course with nothing graded" pins the identical fact at the data layer). `notifications.spec.ts` scans `/notifications` once, in both themes — Donna's inbox is never empty, so there is only ever the populated list to scan. All three files copy `shell.spec.ts`'s own `freezeAnimation` helper verbatim rather than importing it, the same duplication `journey.spec.ts`'s own comment on the same helper already explains: a spec file that exports turns into a module Playwright still collects as a test file, and four duplicated lines cost less than a shared-helper module none of these files otherwise needs.

Running the new gradebook scans surfaced two real violations, both on `/grades` with a course that has marks, neither on the empty one — proof in itself that both trace to the week accordion's own markup, which an empty course never renders. `aria-prohibited-attr`: `ItemVerdict`'s own chip carried `aria-label="Passed"`/`"Not passed"` on a bare `<span>`, whose implicit ARIA role (`generic`) the ARIA spec excludes from name calculation entirely — the label was being silently thrown away, not merely undecorated. `role="img"` fixes it: the smallest role that both accepts a label and fits what the chip is, a small painted icon standing in for a word. `heading-order`: `AccordionHeader` (`src/components/ui/accordion.tsx`, inside `GradeWeek`) wraps every week's trigger in an actual `<h3>`, unconditionally — Radix's own implementation, not a prop either component can turn off — and `GradesPage` had nothing between that h3 and its own single `<h1>`. `CoursesPage` solved the identical problem for `CourseListRow`'s own accordion already; `GradesPage` now carries the same `<h2 className="sr-only">Weekly grades</h2>`, real heading text a sighted reader never needs since the page already says as much out loud, landing between the two levels for exactly the reason `CoursesPage`'s own comment on its `<h2 className="sr-only">Enrolled courses</h2>` gives.

`geometry.spec.ts` gains six tests, five pinning a single literal pixel value apiece — the day grid's `HOUR_PX`/`DAY_WINDOW.hourPx` (80, measured as the vertical gap between two adjacent hour labels rather than read off any one element's own style, since the value is a spacing, not a size), the planner event card's own radius (16, `.event`'s `var(--r-lg)`), the gradebook chain node's diameter (32, `.progress-chain .node`), the score ring's diameter (76, `.score-ring`, checked on both of the gradebook's own rings independently so neither can stand in for the other), and the notification row's kind circle (36, `.notif .ic-circle`). None of the five had ever shipped wrong; each guards against the day a fixed pixel size stops being immune to the same failure mode the file's first eleven values already suffered, on an axis jsdom is exactly as blind to whether the number is right or wrong.

The sixth is the one this pair of files exists to make provable at all: that a two-up planner event's badge row paints nothing past its own week-grid day column. `overflow-hidden` on `PlannerEventCard` was already the fix, landed with the grids themselves — this file's own prior entry on the day and week grids describes finding the bug by rendering the pair in a real browser, screenshotting a card's edge, and watching the crop change once the class was added, then states plainly that `event-card.test.tsx`'s own "clips its own content" test can only see the class's presence, because jsdom lays nothing out to be clipped in the first place. That manual screenshot comparison is now an assertion. It is deliberately not a `getBoundingClientRect()` comparison between the badge and the day column: `overflow-hidden` on an ancestor never moves a descendant's own laid-out position, only what gets painted, so the badge's rect reports the same unclipped extent whether or not the class is doing its job — confirmed directly, not assumed, in the mutation table below. The test instead asserts two things: first, that the badge's own unclipped right edge really does fall more than 10px past the column's — proof the row has somewhere to escape to, so the second assertion cannot pass vacuously — then hit-tests a point in that gap with `document.elementFromPoint`, the same technique `journey.spec.ts`'s own "leaves the end of the page reachable at 375" test already uses to tell "present in the DOM" apart from "actually painted there."

**Why it is this way:** Every new assertion here was watched failing against a targeted mutation before it counted, each reverted before the next ran, `pnpm typecheck` and `pnpm lint` clean throughout and `pnpm vitest run` unaffected at `743 passed (743)` — none of these checks live in a place the unit suite could see them change.

| Mutation | Result |
| --- | --- |
| `DAY_WINDOW.hourPx` (`planner.ts`) changed from `80` to `90` | `geometry.spec.ts` — 1 failed, isolated to "the day grid's hour spacing is 80px": `Expected: 80` / `Received: 90` |
| `PlannerEventCard`'s radius class changed from `rounded-md` to `rounded-lg` | `geometry.spec.ts` — 1 failed, isolated to "an event card is rounded to 16px" |
| `ChainNodeDot`'s size class changed from `size-8` to `size-9` | `geometry.spec.ts` — 1 failed, isolated to "a chain node is 32px across" |
| `ScoreRing`'s size class changed from `size-[76px]` to `size-[80px]` | `geometry.spec.ts` — 1 failed, isolated to "a score ring is 76px across": `Expected: 76` / `Received: 80`, on the "Course status" ring first |
| `NotificationRow`'s kind-circle class changed from `size-9` to `size-10` | `geometry.spec.ts` — 1 failed, isolated to "a notification's kind circle is 36px across" |
| `overflow-hidden` removed from `PlannerEventCard`'s class list | `geometry.spec.ts` — 1 failed, isolated to "an event in a week-grid column paints nothing outside that column": `Expected: false` / `Received: true` — the exact regression this test exists to catch |
| Notification body text painted `#f5f5f5` on white | `notifications.spec.ts` — 1 failed (light theme), a real `color-contrast` violation (1.09:1 against `4.5:1` required), proving the scan's own wiring catches a violation rather than merely finding none |
| Planner event title painted `#f5f5f5` on white | `planner.spec.ts` — 1 failed (day view, light theme), the identical `color-contrast` violation, same proof for the second new spec file |

`grades.spec.ts`'s own proof is the two violations above, found rather than introduced: both the `aria-prohibited-attr` and `heading-order` failures were watched directly, on the unpatched code, before either fix landed, and the scan returned to `results.violations` equal to `[]` immediately after each fix — no mutation needed where a real regression already supplied one. The full Playwright suite — `pnpm exec playwright test` — reports `74 passed (74)` after every mutation above was reverted, up from the `56` this pair of files started from: `geometry.spec.ts` grew from `9` tests to `15` (`+6`), `grades.spec.ts` from `1` to `5` (`+4`, two courses in two themes), and `planner.spec.ts`/`notifications.spec.ts` are new files carrying `6` and `2` respectively — `6 + 4 + 6 + 2 = 18` new tests over a `56`-test starting point.

**Wiki page this feeds:** Design-System.md
