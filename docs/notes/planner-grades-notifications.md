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

Every row's `href` goes through a helper in `src/lib/routes.ts`, which
exports `courseHref(courseId)`, `lessonHref(courseId, unitId, lessonId)`,
`gradesHref(courseId)` and `plannerHref({ view, date, kind })`. The grade
notification points at `gradesHref('crs_psy101')` rather than the literal
`/grades?course=crs_psy101`: a query string is the URL shape most able to
drift into two spellings, and the gradebook's own tab links build the same
one.

**Why it is this way:** Storing `readAt` as a nullable fact rather than
alongside a derived `unread`/`read` label keeps read state self-evident from
one field: a row can never claim to be both read (`readAt` set) and unread
(a separate flag) at once, because there is no separate flag to disagree.
`src/fixtures/fixtures.test.ts`'s banned-key scanner enforces this
structurally — `state` is on its banned list — rather than relying on a
convention nobody re-checks. Adding `state: 'unread'` to any notification row
fails `pnpm vitest run src/fixtures/fixtures.test.ts` with `notifications.ts
carries derived keys: state`. The same discipline keeps `kind`'s icon and
colour out of the fixture: a value the UI computes does not get a second,
hand-authored copy sitting beside the fact it's computed from.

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
exists to keep out. The Infinity is `Math.min()`'s own answer for an empty
list, not a branch written beside it: each argument to `Math.min` can only
lower the result, so no arguments leaves it at the identity. Returning `0`
for that case instead — the plausible wrong reading, since a floor of zero
sounds like "nothing to clear" — fails `grade-weeks.test.ts`'s "is
unreachable when nothing passes" with `expected +0 to be Infinity`, because
a `0` floor makes every non-negative percent register as passing even though
no band does. `letterFor` and `computeCourseGrade` in
`src/server/grading/compute.ts` do not read `isPassing`, so the letter and
percent a course resolves to are unaffected by this addition.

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
scoring an unsat item as zero. Changing `points: grade ? grade.points :
null` to `: 0` fails "leaves an ungraded item pending rather than scoring it
zero" and "leaves a week of only ungraded items pending too" directly, and
also "sums possible points over only its graded items, not every item due
that week" (documented further down): once an ungraded item's `points`
reads `0` instead of `null`, the week-level `graded` filter —
`i.points !== null` — can no longer tell it apart from a real zero-point
grade, so it gets folded into both the earned and possible totals instead of
excluded from them, and a week meant to read 50% reads 25% instead.

Sorting the grouped weeks by number rather than relying on `Map` insertion
order is also load-bearing, not defensive habit: PSY101's own item list is
not already week-ordered (`assignment_1`, `assignment_2`, `quiz_1`,
`participation_1`, `final_1` land in weeks 3, 5, 4, 6, 11 — quizzes and
assignments interleave), so even the un-reversed fixture only comes back
`[3, 4, 5, 6, 11]` because of the explicit sort. Replacing
`.sort(([a], [b]) => a - b)` with the argument-less `.sort()` fails "numbers
weeks from the term start, Monday to Sunday" and "orders weeks by number,
whatever order the items arrive in," plus "groups an item by its due date,
not the date it was graded" (documented further down), which reuses the same
un-reversed, not-week-ordered fixture call. `.sort()` compares weeks as
strings, so week 11 sorts before week 3 in all three.

How a week's `percent` is actually assembled from its items, rather than
merely stated to be, is pinned by hand-built tests rather than left to
inference. `groupItemsIntoWeeks` takes plain arrays, so every case below is built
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
Replacing the points-ratio percent with `graded.reduce((sum, i) => sum +
i.percent!, 0) / graded.length` fails only that test (`expected 55 to be
close to 26.363636363636363`). "Leaves percent null for a zero-point item
rather than dividing by zero" (documented further down) does _not_ fail
alongside it, even though its single item's `percent` is `null` and `null`
would coerce to `0` inside this mutated `reduce`: that item's
`pointsPossible` is `0`, so the week-level `possible === 0` guard returns
`null` before the mutated formula ever runs — the guard decides that test's
outcome regardless of what the guarded branch computes, so no mutation to
the ratio itself can reach it. The same guard shields that test from a wrong
denominator more broadly: replacing `possible` with `graded.length` in the
ratio (leaving the `possible === 0` guard's own `possible` untouched) fails
"scores a week from the points of its graded items" and "fails a week that
falls under the scheme's passing floor," plus "sums points…" and "sums
possible points…", each wrong in its own way once the denominator is a count
of items rather than a sum of points. "Leaves percent null for a zero-point
item…" stays green for the identical reason: the guard still sees the
correctly-computed `possible` of `0` and returns `null` before the wrong
denominator is ever used.

**Which items count toward that ratio** is pinned two more ways. The two
items above also carry different categories — every other multi-item week in
this file shares one — because restricting aggregation to whichever category
the first item happens to carry would otherwise agree with the correct
answer on every one of them; filtering `graded` to `i.categoryName ===
weekItems[0]!.categoryName` fails only this test.
"Sums possible points over only its graded items, not every item due that
week" needs a week with one graded and one ungraded item — every other
multi-item week here is all-graded or, for week 11, all-ungraded, and the
all-ungraded case short-circuits before the denominator is used at all. A
50/100 alone reads 50%; summing every item's `pointsPossible` into the
denominator regardless of grading, an ungraded 100-point item folded in
turns the same 50 earned points into 25%. Replacing
`graded.reduce(…pointsPossible…)` with `weekItems.reduce(…pointsPossible…)`
fails only this test.

**`isPassing` is recomputed at each level, never copied between them.** A
week whose aggregate crosses the floor while one of its items doesn't needed
its own test — no single-item week and no fixture week can produce one.
"Passes a week from its aggregate percent even when one of its items does
not pass on its own" gives a 100-point item scored 100 and a 100-point item
scored 55 against this scheme's 60 floor: the aggregate is 155/200 = 77.5%,
which passes; the 55-point item does not pass on its own. Keeping the
`percent === null` guard but computing the true branch as
`weekItems.every((i) => i.isPassing !== false)` instead of `percent >=
floor` fails only this test (`expected false to be true`) — every other
week the suite checks has items that agree, where an AND-of-items and a
recomputed-from-aggregate answer coincide. The same test's second assertion,
on the 55-point item's own `isPassing`, isn't a separate gap: it establishes
that a failing item's flag is independently correct.

`isPassing` on a graded, _passing_ item is asserted only by "scores a week
from the points of its graded items," on `week3`'s single item, with a
comment explaining why a hardcoded `true` wouldn't be enough to satisfy that
assertion on its own: hardcoding an item's `isPassing` to `true`
unconditionally still fails elsewhere — "leaves an ungraded item pending
rather than scoring it zero" (`expected true to be null`) and "passes a week
from its aggregate percent even when one of its items does not pass on its
own," on the 55-point item's own `isPassing` (`expected true to be false`) —
neither of which is the new assertion itself, since `true` is what a correct
implementation gives there too.

Neither `isPassing` comparison is exercised at the one value where `>=` and
`>` disagree anywhere else in this file — every other score sits far from
60, this scheme's own floor. "Passes an item and its week exactly at the
scheme's floor, not only above it" scores a single 100-point item exactly
60, and pins both levels independently: flipping the item-level
`percent >= floor` to `percent > floor` fails only this test, on the item
assertion; flipping the week-level comparison instead (with the item-level
comparison restored) fails only this test again, on the week assertion.

**Three fields have no assertion elsewhere in this file.** Item-level
`percent` survives rounding elsewhere only by accident, because the only
non-whole-number item percentage this file otherwise reads at the item
level is `week3`'s own 95% — a whole number. "Keeps an item's percentage
exact rather than rounding it" reads `week5`'s item instead — Assignment 2,
due 4 May, 50/60 ≈ 83.33% — and asserts it unrounded: wrapping the item
percent formula in `Math.round(…)` fails only this test. The
`pointsPossible === 0` guards, one at each level, are otherwise dead code as
far as the suite is concerned, because nothing in the fixtures has
`pointsPossible: 0`. "Leaves percent null for a zero-point item rather than
dividing by zero" pins both, independently: removing the item-level guard
(`item.pointsPossible > 0`) fails only this test, on the item assertion
(`NaN` instead of `null`, from `0/0`); removing the week-level guard
(`possible === 0`) instead (with the item-level guard restored) fails only
this test again, on the week assertion. `feedback` and `name` are otherwise
unasserted too — "derives each item's percentage from its points, not from a
stored field" checks both on `week3`'s item: hardcoding `feedback: null`
fails only this test, and so does swapping `name: item.name` for
`name: category.name` — a plausible copy-paste in the opposite direction
from the one this test's `categoryName` assertion already guards against.

`gradedAt` happens to fall in the same calendar week as `dueAt` for every
grade in the fixtures, and for every hand-built week above too, so nothing
else in this file would notice a week grouped from the wrong field. "Groups
an item by its due date, not the date it was graded" regrades Assignment 1 —
due 20 April, week 3 — on 1 June, which falls in week 9, and asserts it
still shows up under week 3: grouping by `grade?.gradedAt ?? item.dueAt`
instead of `item.dueAt` fails only this test.

Item-level `percent` and `rangeLabel` are not at risk from the
one-item-per-week shape that motivated most of the tests above: both are
computed inside the per-item loop, before items are grouped into weeks at
all, so neither can depend on how many other items share a week. Dropping
the item percent formula's `* 100` fails four tests, all tracing back to the
one formula rather than to the week aggregate leaking the bug: the
item-level percent test directly (`0.95` instead of `95`); "scores a week
from the points of its graded items," on that test's item-level `isPassing`
assertion specifically, because `0.95` no longer crosses the `60` floor,
while the week's own `percent` and `isPassing` stay correct at `95` and
`true`, unaffected; "passes an item and its week exactly at the scheme's
floor," for the identical reason (`0.6` doesn't cross `60` either); and
"keeps an item's percentage exact rather than rounding it," whose `week5`
assertion catches `0.833…` directly — every week-level `percent` and
`isPassing` value in the run stays correct throughout.

Which week a date falls in has its own guard, at the source rather than in
this file — see the next entry.

**Wiki page this feeds:** Architecture-Overview.md

## UTC-safe date arithmetic: guarding it at the source, not at one boundary

**Audience:** Contributors adding or reviewing any module that turns a
stored ISO timestamp into a calendar day, a week number, or a relative label
— today `grade-weeks.ts`, `format.ts`, `server/queries/dashboard.ts`,
`server/derive/day-layout.ts`, `server/queries/planner.ts`, and
`components/olive/planner/mini-calendar.tsx` — and anything added under
`src/` after them.

**Public surface:** `src/lib/date-safety.test.ts`, and the `TZ` pin in
`vitest.config.ts` and `playwright.config.ts`. The scan reads every non-test
`.ts` and `.tsx` module under `src/` for seven local-timezone `Date`
accessors — `getFullYear`, `getMonth`, `getDate`, `getDay`, `getHours`,
`getMinutes`, `getSeconds` — and fails, naming the file and the accessor, if
it finds one. Nothing in this codebase reads a date field through one of
these; every date field goes through the matching `getUTC*` accessor
instead, in `grade-weeks.ts`'s `weekNumberOf` and `groupItemsIntoWeeks`, in
`format.ts`'s `formatRelative`, `formatEventTime`, and `formatWeekLabel`,
in `dashboard.ts`'s search for the Monday that opens the current week, in
`day-layout.ts`'s `deriveNowLine`, in `planner.ts`'s weekday and
day-of-month labelling, and in `mini-calendar.tsx`'s `dateFromIso`.

**What a reader must understand:** The same instant reads as a different
calendar day depending on the reader's timezone — a bare due date read
through `getMonth`/`getDate` instead of `getUTCMonth`/`getUTCDate` moves an
item into the wrong week for roughly half the world's readers, and is
invisible on a UTC-zoned CI runner and on most contributors' own machines.
A regression test built around one boundary date only catches this if
whatever machine happens to run it sits on the wrong side of UTC at the
moment it runs. This guard reads source instead, so the answer no longer
depends on where or when the suite executes.

That difference is not hypothetical. Running `pnpm vitest run
src/server/derive/grade-weeks.test.ts` with `weekNumberOf`'s `getUTC*` calls
swapped for their local equivalents fails "draws the week boundary at Monday
00:00 UTC, not a moment before or after it" — whose two items sit thirty
minutes either side of that boundary and land in different weeks at any
non-zero offset. Changing the pin itself to `UTC` makes the identical
mutation pass, the boundary test included: at zero offset, local getters and
`getUTC*` getters return the same numbers, so the mutated code computes
exactly the same answer the correct code would. The pin has to be edited to
see this — a `TZ=` in front of the command does not do it, because
`vitest.config.ts` sets `process.env.TZ` itself and so wins over whatever
the shell exported. That is the point of setting it there: the suite's zone
is a property of the repository, not of the machine. A regression test built
around one boundary date is exactly as timezone-dependent as the bug it
exists to catch.

Two things follow from that. `pnpm vitest run src/lib/date-safety.test.ts`
fails the same mutation in any zone, at the source, failing "never reads a
date field through a local-timezone accessor" and naming
`src/server/derive/grade-weeks.ts: getFullYear`, `: getMonth`, and
`: getDate` — each twice, once for `start`'s three accessors and once for
`at`'s. And the zone is no longer whatever the machine running the suite
happens to sit in: `vitest.config.ts` and `playwright.config.ts` both pin
`America/Los_Angeles`, Playwright setting it for the browser context and for
the Next server it drives. The negative offset is the point — at UTC the two
readings agree, so every bug of this class passes.

The two guards answer different questions and neither replaces the other.
The scan reads what a module writes; the pin catches what a library does
with a date the module hands it, which no scan of this codebase's own source
can see. `Calendar` passes `timeZone: 'utc'` to `react-day-picker` for
exactly that reason: its default `DateLib` resolves a day's year, month and
date through the runtime's local accessors, so at a negative offset the
instant for the first of a month renders as the last day of the previous
one — the caption showing April over a screen showing May, with every event
dot and the highlighted day a day early.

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

**Why it is this way:** The scan covers `src/` whole rather than the
directories that hold date arithmetic today. Naming roots means deciding, in
advance, where such arithmetic is allowed to appear — and a date computation
that lands outside them is not caught, it is simply never read, which in a
passing run looks exactly like a file that was read and found clean. Six
files under `src/` extract a calendar field from an instant:
`grade-weeks.ts`'s `weekNumberOf` and `groupItemsIntoWeeks`; `format.ts`'s
`formatRelative`, `formatEventTime` and `formatWeekLabel`;
`server/queries/dashboard.ts`'s search for the Monday that opens the current
week; `server/derive/day-layout.ts`'s `deriveNowLine`;
`server/queries/planner.ts`'s week-grid day headers; and
`components/olive/planner/mini-calendar.tsx`, which reads a viewed day's
`getUTCFullYear`/`getUTCMonth` to build the month it hands `Calendar`. That
last one is a component, which is the whole argument for the wider scope:
date arithmetic does not stay in the two directories where it started.
`server/derive/unit-state.ts` and `server/queries/course-detail.ts`, by
contrast, only ever compare raw millisecond instants through `Date.parse`,
never extract a calendar field from either side, and so have no
local-vs-UTC question to get wrong in the first place — scanning them costs
nothing and finds nothing, which is the correct answer, not an oversight.

`.tsx` files are read as `.tsx`. TypeScript decides whether to parse JSX
from the filename it is handed, and a component parsed under a `.ts` name
recovers from the resulting syntax errors without throwing, returning an
AST missing most of the file — a clean report on a file it barely read. The
scan passes each real path through, and "finds an accessor called inside
JSX" is the case that holds it there. "Reaches components, not only server
and library modules" is a second guard against the same blind spot from the
other side: dropping `.tsx` from the walk would still leave hundreds of
`.ts` modules in the list, so a count-based vacuity check would keep
passing while every component went unread. Test files are excluded the same
way `theme.test.ts`'s colour-literal scan excludes `.test.tsx` files: this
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
after `b` and never see that `c` still falls inside `a`. Replacing the
running-maximum comparison with a comparison against only the previously
grouped span fails exactly that case: `byId(laid, 'c').column` comes back
`0` (its own new group) instead of `1` (reusing `b`'s column inside `a`'s
group), and `columnCount` splits 1/2 instead of agreeing at 2 across all
three.

The overlap-vs-touch distinction guards a real failure mode, not just a
theoretical one: without the `rawEnd > rawStart` guard, a "ghost" event
clamped to nothing survives the `end < start` check alone (`end === start`
isn't `end < start`) and renders anyway, at whatever pixel offset its
clamped instant landed on — stealing half the width from whatever real
event it happens to land next to, or drawing a sliver below the bottom of
the grid box for one clamped at the closing edge. Removing the
`rawEnd > rawStart` guard reproduces exactly that in the two edge-drop
tests: an event ending exactly at the window's opening instant renders at
`topPx: 5` instead of being dropped — squarely on top of whatever real
event opens the grid — and one starting exactly at the closing instant
renders at `topPx: 885` with the floor's `heightPx: 10`, so its own bottom
edge lands at 895 against an eighty-pixel, eleven-hour grid that is only
880px tall: fifteen pixels of ghost box hanging below the grid.
Clamping matters the same way for events that only partially fall outside
the window: removing the lower clamp turns a clamped `topPx` of `5` into
`-75` and lets an event that should have been dropped as entirely outside
the window back into the result.

The event-level finiteness guard is provable independently of the
touch-drop guard next to it, not just plausible by inspection: a two-event
day where one row is given `startsAt: 'not-a-date'` and a genuine `endsAt`
— malformed on only one side, so an `&&` in place of the guard's `||` would
still let it through — is dropped while the other event lays out unaffected
(`topPx: 85`, `heightPx: 70`, unchanged from a plain two-event day).
Removing that check lets the malformed row back into the result, with the
well-formed event still correct and the malformed one now present in the
output instead of absent.

The window-level guard is necessary independently of the event-level one:
with only `rawStart`/`rawEnd` checked, a window built from an unparseable
`dayStartsAt` still returns every event in a call — none dropped, all of
them present with `topPx: NaN, heightPx: NaN` — because a `NaN` bound
poisons `Math.max`/`Math.min` no matter what the event's own dates say. The
regression test feeds two entirely well-formed events into a window whose
`dayStartsAt` is `'nonsense'` and asserts the array comes back empty, not
merely that nothing in it is `NaN` — a looser assertion would pass on the
broken code too. Removing the window-level guard reproduces exactly that,
`expected [ { id: 'a', topPx: NaN, … }, { id: 'b', topPx: NaN, … } ] to
deeply equal []`, isolated to that one test.

**Wiki page this feeds:** Architecture-Overview.md

## Query preamble: one enrollment gate, one course-state resolver, pulled out once seven call sites needed them

**Audience:** Contributors adding a new learner-scoped, course-scoped query,
or anyone touching enrollment or unit-state resolution in the six queries
that already exist.

**Public surface:** `enrolledCourseIds`, `isEnrolled`, and `unitStatesFor` in
`src/server/queries/enrollment.ts`. Consumed by `getDashboard`
(`dashboard.ts`), `getCourseList` (`course-list.ts`), `getCourseDetail`
(`course-detail.ts`), `getLesson` (`lesson.ts`), `getPlanner` (`planner.ts`),
and `getGradebook` (`gradebook.ts`). Not every one takes all three:
`getPlanner` and `getDashboard` need only `enrolledCourseIds`, while
`getGradebook` is the one caller that reads all three.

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

Each of the four callers reaches the same enrollment and unit-state facts
through this one shared implementation rather than a copy of its own —
which is what keeps four independent call sites from drifting apart from
each other the way a hand-repeated preamble eventually does. `getDashboard` calls `enrolledCourseIds` alone,
because the dashboard has no per-course unit journey to resolve — it names
its local `Set` `enrolledCourseIds`, the same as the imported function, so
the import is aliased (`enrolledCourseIds as getEnrolledCourseIds`) rather
than the call site renamed. `getCourseList` calls `enrolledCourseIds` once
for the whole `Set`, then `unitStatesFor` once per enrolled course inside
its `.map()`, taking `units`, `lessons`, `states`, and `progress` all from
that one call rather than filtering `lessonProgress` separately.
`getCourseDetail` calls `isEnrolled` once as its single-course gate, checked
before the course itself is looked up rather than folded into the same
`.find()` predicate — a distinction that would only matter if a real course
could exist with an enrollment row pointing at a course id absent from
`courses`, which `enrollments` being built directly from `courses` in
`src/fixtures/catalog.ts` rules out — then calls `unitStatesFor` once,
taking `progress` the same way `getCourseList` does rather than computing
its own. `getLesson` calls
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
wrong. The four existing query suites' own assertions are unchanged by this
extraction — the same behaviour, expressed once instead of seven times —
and `enrollment.test.ts` adds seven more cases: six exercising the three
functions directly, one more proving `unitStatesFor`'s sort against a
course whose units are authored out of order (described below).

Three mutations show what those seven tests do and do not catch on their
own, without the four call sites behind them. Dropping `unitStatesFor`'s
`userId` filter (`lessonProgress` in place of
`lessonProgress.filter((p) => p.userId === userId)`) fails only
`enrollment.test.ts`'s "resolves states from the named learner's progress,
not everyone's," even though `progress` now also flows straight into three
query call sites. It stays isolated to that one test because
`lessonProgress` in `src/fixtures/progress.ts` holds rows for `usr_donna`
alone — no other learner has ever completed or started anything in this
fixture set — so for every call any of the four query suites makes, all of
which use `usr_donna`, the mutated "everyone's progress" and the correct
"this learner's progress" are the same array. Only `enrollment.test.ts`'s
own comparison, which deliberately calls a second, different learner
(`usr_nobody`) against the same course, can tell them apart.

`isEnrolled` dropping its own `userId` clause (`enrollments.some((e) =>
e.courseId === courseId)`) is the mirror image, and `enrollment.test.ts`
catches it directly. Doing so takes a learner enrolled in _some_ courses
rather than all of them: `usr_donna` holds a row in every course that
exists, so a courseId-only check answers identically to the correct one for
every course she could be asked about. `usr_carl` holds exactly one, in
PSY101, so "is false for a real course this learner alone is not enrolled
in" — Carl against `crs_soc101` — fails against that mutation and nothing
else does. `enrolledCourseIds` needs the same shape for the same reason: its
Donna case answers six either way, because the only other enrollment row
names a course she already holds, so Carl's count of one is what separates
them.

Two query suites fail alongside it, each on its own scenario:
`course-detail.test.ts`'s "returns null for a real course a learner is not
enrolled in" (`usr_anisha` against Donna's `crs_psy101`) and
`lesson.test.ts`'s "returns null for a learner with no enrollment in the
course" (`usr_anisha` against the same course), both expecting `null` and
getting a full view instead.

The third test demonstrates something the other six cannot. `crs_psy101`'s
units are already ordinal-ascending in `src/fixtures/content.ts`, so no
assertion built against it — including "orders units by ordinal and
resolves a state for each" — can tell a sorted `unitStatesFor` result from
an unsorted one; reordering the fixture file is not the fix, since
`course-list.test.ts`'s per-course unit-state assertions key off the
current authored order and the blast radius of moving it is real.
`enrollment.test.ts` also mocks `@/fixtures/content` for one synthetic
course, `crs_sortprobe`, three units authored C, A, B against ordinals 3,
1, 2 and merged alongside the real fixture data via `importOriginal` rather
than replacing it — proving the sort without moving a line in the fixture
file itself. Removing `unitStatesFor`'s `.slice().sort((a, b) => a.ordinal -
b.ordinal)` fails only "sorts units by ordinal even when the source data is
not, unlike the case above," with `expected [ 'unit_sortprobe_c', …(2) ] to
deeply equal [ 'unit_sortprobe_a', …(2) ]`.

The gate itself is load-bearing, not merely present: deleting `if
(!isEnrolled(userId, courseId)) return null` from `getCourseDetail` fails
"returns null for a real course a learner is not enrolled in" with
`expected { id: 'crs_psy101', …(7) } to be null`, Donna's own PSY101 view
returned for `usr_anisha` instead.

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
disabling the lower-bound comparison (`nowMs < windowStart`) would break both
the wrong-day case and the before-the-grid-opens case together, each
returning a marker (`{ topPx: -1560, timeLabel: '12:30' }` and
`{ topPx: -160, timeLabel: '06:00' }`) where `null` is expected. That the day
and the hour range share one check is not a coverage gap so much as the
honest shape of the arithmetic — `dayStartsAt` is never compared on its own;
it only ever appears added to an hour offset. What is independent of that
conflation is that `dayStartsAt` itself, not `now`'s own calendar day, has to
be the anchor: replacing `dayMs`'s source with `now`'s own date (as if the
grid always represented whatever day `now` falls on) would break only the
wrong-day test and none of the others, because the two hour-boundary tests
already keep `now` and `grid.dayStartsAt` on the same day. The upper bound
(`nowMs > windowEnd`) is independent of both — disabling it alone would break
only the after-the-grid-closes case. The padding is independently pinned
too: removing `padStart` would turn `'09:05'` into `'9:5'`, wrong only for
that one case.

The finiteness guard is independent of the range checks above it in the same
way: removing it would reproduce the exact failure it exists to prevent —
`deriveNowLine('not-a-date', WINDOW)` returns `{ topPx: NaN, timeLabel:
'NaN:NaN' }` instead of `null`, and a window whose `dayStartsAt` can't parse
returns `{ topPx: NaN, timeLabel: '12:30' }` instead of `null`. Both
functions in this file are pure: `deriveNowLine` and `layoutDayEvents` take
their window as a plain argument and read the system clock nowhere, so
constructing a window whose `dayStartsAt` actually parses is the caller's
responsibility, not something either function can enforce — what they
guarantee is that failing to meet that responsibility yields nothing (`null`
here, `[]` in `layoutDayEvents`) rather than a result built from unusable
arithmetic.

The inclusive boundary is independent of the null-path checks above it, not
merely consistent with them: changing the range check from `<`/`>` to
`<=`/`>=` would fail only the two instant tests — `deriveNowLine` at exactly
`windowStart` and exactly `windowEnd` both flip from a marker (`{ topPx: 0,
timeLabel: '08:00' }` and `{ topPx: 880, timeLabel: '19:00' }`) to `null` —
while leaving every other case in the `describe` block unaffected.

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
ordering assertion built from that data alone would still pass, since the
fixture rows are already in newest-first order before the function ever
touches them: the ordering assertion (`rows[0]` is the newest id, `rows.at(-1)`
is the oldest) holds whether or not the code sorts. `notifications.test.ts`
proves the sort a different way instead: it mocks `@/fixtures/notifications`
via `importOriginal`, merging in three rows for a learner that exists only in
that file, `usr_sortprobe`, authored middle, oldest, newest — neither
ascending nor descending — the same technique `enrollment.test.ts` uses for
`unitStatesFor`'s unit-ordinal sort with its own `crs_sortprobe`. Reordering
the real fixture file was rejected for the same reason it was rejected there:
other tests key off the current authored order, and moving it has a blast
radius past this one question. Against that mixed-order fixture, removing
`.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))` would
fail only "sorts rows newest first even when the source data is not, unlike
the case above," reading `['ntf_sortprobe_mid', …(2)]` where
`['ntf_sortprobe_new', …(2)]` is expected — while "orders rows newest first,"
built from already-sorted data, would be unaffected.

The owner filter is load-bearing in the same way `unitStatesFor`'s user
filter is: removing `.filter((n) => n.userId === userId)` would break more
than the two failures a filter-only reading of the fixture comment might
suggest. "Returns only the named learner's rows" and "counts only the named
learner's unread rows" fail as expected, the foreign row now listed and
counted; "returns an empty view for a learner with nothing" fails too,
because `usr_nobody` would then receive every row in the fixture set instead
of none — the same failure a six-case version limited to `usr_donna`'s rows
would produce against the real fixture, just with a shorter array. The two
sort-dependent ordering tests fail alongside them for a related but separate
reason: with no owner filter, the sorted `mine` array spans every mocked
learner at once, and `usr_sortprobe`'s own oldest row (2026-05-10) is older
than anything in `usr_donna`'s six, so both `rows.at(-1)` checks would land on
a stranger's row instead of Donna's own oldest one.

`isUnread`'s derivation and `unreadCount` are each independently
load-bearing. Swapping `n.readAt === null` for `n.readAt !== undefined` — a
plausible "unread means not yet given a value" misreading that still returns
`true` for every row here, since `readAt` is always either `null` or a
timestamp, never absent — would fail only "derives unread from the absence
of a read timestamp," reading `true` where `false` is expected. Swapping
`unreadCount: mine.filter((n) => n.readAt === null).length` for
`unreadCount: mine.length` would fail "counts only the named learner's
unread rows" alone, reading `6` where `2` is expected.

The relative-time label is distinguished from two different wrong
implementations, not just the correct one. Hardcoding `timeLabel: 'Just
now'` would fail only one of the two calls that read it — the first still
reads `'Just now'` by coincidence, but the second, against
`'2026-05-21T10:00:00.000Z'`, expects `'Yesterday'` and would get the
hardcoded string instead. Reading a different field — `formatRelative(n.id,
now)` in place of `formatRelative(n.occurredAt, now)` — fails the same case a
different way, because an id string doesn't parse as a date at all: it would
read `'NaN days ago'` where `'Just now'` is expected. Together the two
failure modes confirm the label is genuinely wired to `occurredAt` and to the
`now` argument, not the system clock or a neighbouring field.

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
flag in either function, since `Intl.DateTimeFormat` is not one of the names
it scans for.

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

**Why it is this way:** Each claim below names a specific mutation to
`planner.ts` and the specific case in `planner.test.ts` that fails because of
it, isolated from every other case unless stated otherwise.

_The enrollment scope._ Replacing `calendarEvents.filter((e) =>
enrolled.has(e.courseId))` with the unfiltered `calendarEvents` would fail
only "shows nothing to someone enrolled in nothing" — `usr_nobody` would then
see every enrolled learner's schedule.

_The date guard, three ways._ Deleting `isCalendarDate` entirely — a bare
`options.date ? options.date : dateKey(now)`, accepting any truthy string —
does not merely fail an assertion, it throws: `dateIso` becomes the literal
string `'not-a-date'`, `mondayOf` builds an `Invalid Date` from it, and
`d.toISOString()` inside the week-grid loop raises `RangeError: Invalid time
value` before any assertion runs, taking down all four date-fallback cases at
once. Narrowing `isCalendarDate` back to the old
`!Number.isNaN(Date.parse(...))` check — no round trip — fails exactly the
three cases a NaN-only check cannot catch: `'2026-02-30'` (rolls forward to
2026-03-02 rather than failing to parse), `'2026-05'` (fills in day `01`),
and `'2026'` (fills in month and day). "Falls back to today when the date
will not parse" — whose own input, `'not-a-date'`, is genuinely unparseable —
stays unaffected by either mutation, which is exactly why a suite built only
from that one case could never catch this: `NaN` is the failure mode a
NaN check handles by construction. The reverse mutation — over-tightening
the round trip by comparing the full ISO instant (`new
Date(ms).toISOString() === date`) rather than the bare date slice — would
fail every test that supplies an explicit `date:` option, falling back to
today incorrectly; "accepts a genuine leap day rather than rejecting it as
malformed" is among them, confirming that test catches a guard that swings
too far the other way, not only one that doesn't swing far enough.

_`eventDates` ignoring the kind filter._ Swapping `mine.map(...)` for
`filtered.map(...)` inside `eventDates` would fail only "dots a day when
anything is scheduled on it, even under a kind filter that hides that day's
own row" — which requests `2026-05-21` under `kind: 'lab'` (that day's only
row, `cal_psy101_7_1`, is a lecture) and expects the day's own dot to survive
regardless. "Reports every date holding an event, for the calendar's dots,"
which only ever calls with the default `kind: 'all'`, would stay unaffected
by the same mutation: with nothing being filtered out, `mine` and `filtered`
are the same array, so that assertion alone cannot tell an unfiltered
`eventDates` apart from one filtered before the dots are read — exactly the
gap the second test exists to close.

_The week grid._ Two independent mutations bear on "builds a Monday-to-Friday
week with each day on its own date and its own events," which asserts the
full five-date sequence rather than looking up one date at a time. Dropping
the `i * DAY_MS` offset (`new Date(monday.getTime())` for every day)
reproduces "the same day five times" directly: the returned `dateIso` array
would read `['2026-05-18', '2026-05-18', '2026-05-18', '2026-05-18',
'2026-05-18']` against an expected ascending sequence. Changing `mondayOf`'s
`back` calculation from `weekday - 1` to `weekday` (a plausible off-by-one,
treating Wednesday's `getUTCDay()` of `3` as three days back rather than two)
shifts the whole week one day early and would fail two tests together — the
week-grid test itself, and "headings read the viewed date in UTC, whatever
day is on screen," whose `weekHeading` assertion also reads `mondayOf`'s
output and catches the same shift independently, reading `'Week of Sunday,
17 May 2026 – Thursday, 21 May 2026'` against an expected Monday-to-Friday
span.

That same week-grid test's ordering claim needs its own proof of a different
kind: the day-events test right above it — "shows only that day's events, in
start-time order" — is provably incapable of catching a missing sort on its
own. `calendarEvents`' four rows for 2026-05-20 are already authored
start-time-ascending in `src/fixtures/activity.ts`, so `onDay`'s plain
`.filter()` preserves exactly that order on its own; removing
`toPlannerEvents`' trailing `.sort((a, b) => a.topPx - b.topPx || a.column -
b.column)` entirely would produce no failure at all against the day-order and
week-count assertions built only from real fixture data — both agree with
the unsorted output purely because the fixture's authoring order and the
correct sorted order happen to coincide. `src/fixtures/activity.ts`'s own
comment on `calendarEvents` names exactly this risk for the layout
column-splitting; it applies to this query's own sort as well. "Sorts by
start time even when the source data is not, unlike the case above" closes
the gap using the same technique `enrollment.test.ts`'s `crs_sortprobe` and
`notifications.test.ts`'s `usr_sortprobe` already established:
`vi.mock('@/fixtures/activity', importOriginal)` merges three synthetic rows
— `cal_orderprobe_mid`, `_late`, `_early`, authored in that order — onto
`crs_psy101` (a course `usr_donna` is already enrolled in) on 2026-05-25, a
date nothing else in the fixture set touches. Against that fixture, the same
sort-removal mutation would fail only the new test, reading
`['cal_orderprobe_mid', 'cal_orderprobe_late', 'cal_orderprobe_early']`
against an expected earliest-to-latest order, while "shows only that day's
events" stays unaffected — exactly as it was before the new test existed.
Because the mock is file-scoped, every other test in the file sees three
extra rows on 2026-05-25; "reports every date holding an event" and the
kind-filter dot test both expect `2026-05-25` alongside the three real dates
for this reason, not because either assertion's own claim changed.

_The hour gutter and `gridHeightPx`._ Both are asserted against literal
values computed independently of the constants `getPlanner` derives them
from, not by re-deriving the same formula inside the test — the risk this
guards against. Dropping `hourLabel`'s `.padStart(2, '0')` would fail the
label array, reading `'8am'` in place of `'08am'` for the opening hour and
`'1pm'` through `'6pm'` for every afternoon one. Changing `hourCount`'s
formula from `endHour - startHour + 1` to `endHour - startHour` (a plausible
off-by-one on an inclusive range) drops the grid's closing hour entirely —
`'06pm'` missing from an otherwise-correct eleven-to-ten-element label array.
Isolating `gridHeightPx` specifically from that same off-by-one (restoring
`hourCount`, then instead adding `DAY_WINDOW.gapPx` into the height formula
alone) would read `890` against an expected `880`, confirming the literal
catches a wrong height even when the label array it sits beside in the same
test is untouched.

_Field mapping._ "Maps every field a row needs, not only its id" reads one
event with a lesson (`cal_psy101_6_1`, the `lessonHref` branch) and one
without (`cal_psy101_6_extra`, the `courseHref` fallback), so both branches
of the `href` decision are exercised rather than whichever one a single
sample event happens to hit. Swapping `KIND_LABEL`'s `lecture`/`lab` entries
would read `'Lab'` where `'Lecture'` is expected on `cal_psy101_6_1`. Reading
`courseCode` off the raw `courseId` instead of the `courses`-keyed lookup
would read `'crs_psy101'` against an expected `'PSY101'`. Always returning
`courseHref` regardless of `unitId`/`lessonId` would fail the lecture's own
`href` assertion, which expects the full `lessonHref` path. Reading
`formatEventTime(e.endsAt)` instead of `e.startsAt` would read `'11am, 20
May'` against an expected `'9am, 20 May'`, the lecture's start. Swapping
`topPx`/`heightPx` between each other has a wide blast radius rather than a
narrow one: because `toPlannerEvents`' own sort keys off `topPx`, corrupting
it also scrambles the day's event order, taking down the field-mapping test
itself along with "shows only that day's events, in start-time order," "sorts
by start time even when the source data is not," and "falls back to every
kind when the filter is not one it knows" — all four depend on events
landing in the geometrically-correct sequence the swap destroys.

_Collision wiring and the now-line._ Hardcoding `column: 0, columnCount: 1`
on every mapped event — bypassing `layoutDayEvents`' own column assignment
entirely, while still calling it for `topPx`/`heightPx` — would fail only
"splits the colliding pair into two columns and leaves the rest at one,"
`cal_psy101_6_2`'s `columnCount` reading `1` instead of `2`;
`day-layout.test.ts` already proves the column algorithm itself in detail,
so this test proves only that `getPlanner` actually reads what it returns
rather than discarding it. Building the now-line's window from
`dateKey(now)` instead of the requested `dateIso` — using the clock's own
calendar day regardless of which day is on screen — fails differently:
viewing `2026-05-21` while `now` sits on `2026-05-20` would draw a marker
(`{ topPx: 160, timeLabel: '10:00' }`) where the test expects `null`,
because the mutated window always represents `now`'s own day rather than the
one actually being viewed. "Draws the now-line on today at the right
offset..." asserts the exact `{ topPx, timeLabel }` pair on the default day
rather than only its non-nullness, precisely so a correctly-wired-by-accident
`now`/window pair — non-null for the wrong reason — would still have
something concrete to disagree with; this mutation demonstrates the failure
mode that assertion exists to catch even though the specific number it
produces here (`160`) happens to be right, since the default day and `now`'s
own day are the same date.

_`view` and `kind` defaults._ Inverting the `view` ternary (`options.view
=== 'week' ? 'day' : 'week'`) would fail only "defaults to the day the clock
falls in" — the only test that reads the `view` field itself; every other
test either passes `view: 'week'` explicitly or never inspects the field,
since `view` only labels which of `dayEvents`/`weekDays` the caller should
render and does not gate which one gets computed. Inverting the kind
filter's predicate (`e.kind !== kind` in place of `e.kind === kind`) would
fail two tests together: "filters to a single kind" fails directly, and the
kind-filter dot test fails alongside it because `kind: 'lab'` would then
_exclude_ every lab and keep everything else, so `2026-05-21`'s lecture would
survive into `dayEvents` where the test expects it filtered away. Dropping
`FILTERABLE.includes(...)` from the kind guard (accepting any truthy string
as a real kind) would fail only "falls back to every kind when the filter is
not one it knows" — `kind: 'nonsense'` would then filter to `e.kind ===
'nonsense'`, matching nothing, where the correct behaviour is to fall back
to `all` and return every one of that day's four events.

_Headings._ Changing `dayHeadingFor`'s `weekday` option from `'long'` to
`'short'` would read `'Wed, 20 May 2026'` against an expected `'Wednesday, 20
May 2026'` — a reminder that `date-safety.test.ts`'s silence on this function
is not itself proof the formatting is correct, only that it isn't wrong in
the one specific way that scanner checks for; the literal-string assertion is
what actually pins the format. Changing `weekEnd`'s offset from
`monday.getTime() + 4 * DAY_MS` to `+ 5 * DAY_MS` would fail the same way,
the week heading's closing date reading `'Saturday, 23 May 2026'` in place of
the intended Friday.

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
`grades`). Dropping `grades.filter((g) => g.userId === userId)` in favor of
the unfiltered `grades` array would fail two tests together: "scores the
course from the named learner's grades and nobody else's" fails on Carl's own
view, which would then carry all four of Donna's items alongside his one,
reading `['gitm_psy101_assignment_1', …(3)]` against an expected
`['gitm_psy101_quiz_1']`; and "derives the course letter rather than reading
a stored one" fails on Donna's own view for a different reason: `gradeByItem`
is a `Map` keyed by `gradeItemId`, so Carl's 14/20 mark on the item they
share would overwrite Donna's 18/20 one, turning her B+ into a B− even
though every other row is still hers alone. The same fixture pair also
proves `isCurrent`: hardcoding it to `false` would fail only "offers a tab
per enrolled course and marks the one being shown," reading `[]` against an
expected `['PSY101']`.

Only `gradeCategories` is filtered by course. `gradeItems` is passed whole,
because `groupItemsIntoWeeks` and `computeCourseGrade` both reach an item
through the categories list they are given and drop any item whose
`categoryId` isn't in it — a course-scoping `groupItemsIntoWeeks` already
owns, documented in the entry above this one. A second filter on the item's
own `courseId` would answer a question the first has already answered, and
having both would make neither testable: a foreign item let through by a
dropped `items` filter still cannot resolve a category from a scoped
`categories` list, and a foreign category let through by a dropped
`categories` filter has no item referencing it in a scoped `items` list.
Each would shield the other from every mutation aimed at it, and the
scoping would be proven by nothing.

With one filter, the category join is the single thing keeping another
course's rows off this screen, and removing it fails two tests. Replacing
`groupItemsIntoWeeks`'s `if (!category) continue` with a placeholder
category — so a foreign item carries on through the loop rather than being
dropped — fails "shows only items whose category belongs to this course",
which names the whole expected item list rather than checking that one
foreign item stayed out, and "shows an em-dash for a course with nothing
graded", where PHY101 with every item in the fixture set now reachable
computes a real letter instead of the em-dash. `fixtures.test.ts` holds a
grade item's `categoryId` and its own `courseId` to naming the same course,
which is what makes scoping by one of them the same partition as scoping by
the other.

Eight assertions in this suite read as though they catch a mutation they do
not. Six are closed here; the two that stay open are described further down,
each with the fixture shape it would need. Three closed without adding a
synthetic fixture module, because a real learner already in the fixture set
fits.
"Offers a tab per enrolled course" lists all six of Donna's tabs in catalog
order — the same order `courses` itself is authored in, and the same order
`enrollments` was authored in for her — so a version of `getGradebook` that
lists every course rather than only the enrolled ones (`tabs:
courses.map(...)`, no `.filter((c) => enrolled.has(c.id))`) would return the
identical six-code array for Donna, telling nothing apart. Carl's own tabs
are what tells a filtered list from an unfiltered one apart: his one-course
enrollment is exactly the distinguishing fact, so "scopes Carl's own tabs to
the one course he is enrolled in" reads `getGradebook('usr_carl',
...).tabs` and expects `['PSY101']` alone. Dropping the enrollment filter
would fail two tests, not one: Carl's fails as expected, reading `['PSY101',
'SOC101', …(4)]` against an expected `['PSY101']`, and Donna's fails
alongside it, gaining a seventh tab, `'CPL100'` — a side effect of
`crs_completeprobe`, the course built below to pin the `statusLabel`
boundary, sharing this file's mocked `courses` array: Donna is not enrolled
in it, so an unfiltered tabs list would leak it into her view too. This is
not a second, deliberate proof — it is incidental to a course added for an
unrelated reason, and would vanish if that course's mock were ever removed or
scoped to its own file. Carl's test is the one built to catch the enrollment
filter directly, regardless of what else this file happens to mock alongside
it. Separately, "refuses a course the learner is not enrolled in" calls
`getGradebook` with `'usr_nobody'`, an id with no row in
`src/fixtures/users.ts` at all — not merely one with no enrollment.
`getGradebook` returns `null` from two independent places:
`!isEnrolled(userId, courseId)` first, and `!learner` (the `users.find`
lookup) second, and `'usr_nobody'` satisfies the second regardless of the
first, so deleting the `isEnrolled` check entirely leaves that one case
passing on its own. "Refuses a course a real, unenrolled learner is not
enrolled in" calls the same function with `'usr_anisha'` instead — a real
row in `users`, with zero rows in `enrollments` — and isolates the gate:
removing `isEnrolled` would fail only that one test, returning a full PSY101
view instead of `null` — the same argument `course-detail.test.ts`'s "returns
null for a real course a learner is not enrolled in" already makes for
`getCourseDetail`, with `usr_anisha` for the same reason. And "carries one
chain node per unit, in ordinal order" reads the exact eight-state array
`src/server/derive/parity.test.ts` already pins for PSY101 at `REFERENCE_NOW`
(`done` ×5, `current`, `available`, `locked`) rather than merely asserting
that every state is defined, so hardcoding every chain node's `state` to
`'available'` would fail only that assertion.

A fourth gap needed one synthetic learner, because no real one disambiguates
it: "opens on a course that actually has marks in it" pins
`defaultGradebookCourseId('usr_donna')` to `'crs_psy101'` — both Donna's
first enrolled course and the first one holding a mark, so a version of the
function that drops the marks-seeking `withMarks` lookup entirely (`return
courses.find((c) => enrolled.has(c.id))?.id ?? null`) would return the
identical id; Donna is enrolled in every course, PSY101 first and already
marked, and Carl is enrolled in exactly one, so neither tells the two
implementations apart. `usr_markprobe` exists only in this test file, mocked
into `enrollments` (`@/fixtures/catalog`) and `grades`
(`@/fixtures/assessment`) via the same `importOriginal`-merge technique
`enrollment.test.ts` and `notifications.test.ts` already established, each
additive and leaving every other test's inputs untouched: enrolled in SOC101
(ahead of MAT201 in catalog order, no mark) and MAT201 (one mark, on
`gitm_mat201_homework_1`). "Prefers a marked course over the
merely-first-enrolled one" pins the answer at `'crs_mat201'`; the same
`withMarks`-dropping change would fail only that test, reading `'crs_soc101'`
against an expected `'crs_mat201'`, while the original `usr_donna` and
`usr_nobody` cases stay unaffected.

Two gaps are left open rather than closed here, because closing either would
need a course or a chain shape nothing in the fixture set — real or
synthetic-but-proportionate — currently has occasion to produce. "Carries one chain node per unit, in
ordinal order" reads PSY101's ordinals and finds `[1, 2, 3, 4, 5, 6, 7, 8]` —
the same order `src/fixtures/content.ts` already authors PSY101's units in —
so a version of `getGradebook` that reads units straight from
`@/fixtures/content` and filters by course, bypassing `unitStatesFor`'s sort
entirely, would produce the identical array: replacing `courseUnits.map(...)`
with `units.filter((u) => u.courseId === courseId).map(...)`, imported
directly from `@/fixtures/content`, produces no failure. `unitStatesFor`'s
own sort already has independent proof against an out-of-order fixture
course in `enrollment.test.ts`, so nothing about `getGradebook` itself
proves it relies on that sort rather than incidentally agreeing with
already-ordered source data; closing that gap here would need a second
course authored out of ordinal order, mocked across both `catalog.ts` and
`content.ts` together, to make a real chain node exist for it at all.
"Shows an em-dash for a course with nothing graded" reads PHY101, which has
zero grade categories and therefore nothing graded — the same fact stated
two ways. Swapping the em-dash condition from `computeCourseGrade`'s own
null return (`courseGrade ? courseGrade.letter : '—'`) to a check against
category count instead (`categories.length === 0 ? '—' :
courseGrade!.letter`) — reading "nothing to grade" off the wrong one of
those two facts — still passes both the B+ assertion and the em-dash one
today, because no course in the fixtures holds categories that are not yet
fully graded: PSY101, SOC101, and MAT201 all have marks already, PHY101,
PHI102, and POL101 all have zero categories, and `crs_completeprobe` (built
below to pin the `statusLabel` boundary) has zero categories too, the same
shape as the three real ungraded courses rather than the shape this gap
needs — so nothing distinguishes "this course's category weights resolve to
nothing" from "this course simply has no categories to weigh" for any input
this suite supplies. This is a distinction the current fixture data has no
way to express, not merely one this suite happens not to exercise: closing
it needs a course with at least one `GradeCategory` row and at least one
`GradeItem` row, but zero rows in `grades` for any of that course's items —
a course mid-term, syllabus published, nothing marked yet. No course in
`src/fixtures/assessment.ts` has that shape today. Adding one would let a
test assert the em-dash appears from `computeCourseGrade`'s own null return
specifically, not from an empty `categories` array standing in for it — the
two conditions this paragraph shows can otherwise coincide on every course
this fixture set currently has. Four of `GradebookView`'s nine fields — `courseName`, `learnerProgram`,
`progressPercent`, and `statusLabel` — are reached by "carries the learner
and course-level facts alongside the tabs", which reads
`src/server/derive/parity.test.ts`'s own pinned 70% for Donna's PSY101
progress rather than a freshly guessed number. Each is independently
load-bearing: corrupting `courseName` or `learnerProgram` alone fails only
that one test, since neither is read by the status cases below. Corrupting
`progressPercent` fails five, because all four of those cases assert the
percentage alongside the label. Hardcoding `statusLabel` to `'In-progress'`
fails only "labels a course Complete only once every required lesson is
done" — the one case where the correct answer is the other word, which is
what makes the other three cases a check on the label's reasoning rather
than on its value.

Having an assertion on `statusLabel` is not the same as pinning the
question it answers. "Complete" means every unit in the course is `done`,
read from the unit states `deriveUnitStates` already resolves from the
lesson rows — not from `progressPercent`, which is rounded for display.
Reading the rounded number instead is a real wrong answer, not a stylistic
difference: at 199 of 200 required lessons `deriveCourseProgress` returns
`Math.round(99.5)`, which is 100, and a course with a lesson still to go
would announce itself finished.

No real fixture course reaches 100% for any learner, and none produces a
ratio whose rounding disagrees with itself, so the cases here are built for
the purpose. `crs_completeprobe` carries a hundred required lessons,
generated rather than hand-listed, with two learners who exist only for this
file — one who has finished every lesson, one who is one short. "Labels a
course Complete only once every required lesson is done" reads the first;
"still reads In-progress one required lesson short of Complete" reads the
second, at 99%. `crs_roundprobe` carries two hundred, with a learner who has
finished 199: "reads In-progress at 199 of 200, where the displayed
percentage says 100" asserts the ring and the label disagreeing, which is
the only ratio in either course where they can. `crs_emptyprobe` carries one
unit holding one optional lesson: "does not call a course with no required
work Complete" pins the vacuous case, since `deriveUnitStates` calls a unit
with no required lessons `done` — it must, or an empty unit would deadlock
every unit released behind it — leaving a whole course `done` for a learner
who has opened none of it.

The two halves of the condition are independently load-bearing, each against
the mutation it exists to catch. Reading `progressPercent >= 100` instead of
the unit states fails only the 199-of-200 case. Dropping the
`courseLessons.some((l) => l.required)` guard, leaving the unit-state check,
fails only the empty-course case. Hardcoding the label to `'In-progress'`
fails only the finished course, as the field-corruption note above records.

A second learner sharing a grade item with the first is exactly the shape a
green suite does not catch on its own. `src/server/derive/grade-weeks.test.ts`'s own `psyWeeks()`
helper, which most of that file's tests read through, passes the fixture
set's entire, unfiltered `grades` array into `groupItemsIntoWeeks`, which
keys grades by `gradeItemId` in a `Map`. Carl's mark on `gitm_psy101_quiz_1`
sits later in that array than Donna's mark on the same item, so it would
silently win the Map's last-write-wins semantics: every call through
`psyWeeks()` would score Donna's week 4 from Carl's 14 points, not her own
18 — `psyWeeks().find((w) => w.weekNumber ===
4)!.items[0]!.points` would read `14` rather than `18`. Nothing in that file
asserts on week 4's content — only its presence in the returned
week-number list — so the rest of the suite stays green regardless of
which learner's mark wins. `psyWeeks()` and the file's four other call sites that
read `grades` unfiltered are repointed through a `mine()` helper — the same
owner-scoping every production query here already applies before calling a
function exactly like this one — and "scores week 4 from Donna's own quiz
mark, not a mark that happens to share the same item id" pins a value
nothing else in the file checks: leaving `psyWeeks()` on the unfiltered
array would fail only that new test, reading `14` where `18` is expected.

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
apply the existing one. Each of those filters is the only thing standing
between one wrong answer and the screen, which is what makes each of them
testable: a filter whose removal some other filter silently covers for is a
line that cannot be shown to matter, and this query has none. Scoping the
categories is what course-scopes the items, because `groupItemsIntoWeeks`
and `computeCourseGrade` both match an item through its category — and
`fixtures.test.ts` holds an item's `categoryId` and its `courseId` to naming
the same course, so the two ways of asking are one partition rather than two
that happen to agree. Each claim above names the exact test that would
fail and the exact wrong value it would produce, rather than a general
description of the risk — which is what separates the assertions worth
strengthening from the ones left as documented, open questions. Six of the
eight close on a fact this fixture set already had (Carl's own tabs,
Anisha's real non-enrollment, PSY101's pinned progress and chain states, a
two-course learner with marks on the second course only) or on one built for
the purpose (`crs_completeprobe`, `crs_roundprobe` and `crs_emptyprobe` with
their learners, generated rather than hand-listed, exist only to give the
status label a finished course, a course one lesson short, a ratio whose
rounding disagrees with the rows, and a course with nothing to finish).
Two stay open: proving `getGradebook` relies on
`unitStatesFor`'s sort rather than agreeing with it by chance, and telling
"nothing graded" apart from "nothing to grade," would each need a course
shaped a way none of PSY101, SOC101, MAT201, or this file's own probe
courses is,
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

The dark value is not the light theme's own hex carried forward. Falling through to the light theme's `#0050A3` with no dark override at all would fail all three dark assertions at once: `--accent-blue-strong on --background` measures `2.40:1`, `on --card` `2.22:1`, `on --muted` `2.08:1`, all against the 4.5:1 floor. `#5B9BFF` clears every surface instead: `6.81:1` on `--background`, `6.28:1` on `--card`, `5.88:1` on `--muted` — the figures recorded beside the token itself, in the same comment style `--primary-strong` already uses.

`--planner-stripe` is a different kind of token. It is the day grid's diagonal hatching — paint across a span of cells, not a glyph and not the edge of a control — so neither the 4.5:1 text floor nor WCAG 1.4.11's 3:1 non-text floor applies to it, for the same reason `theme.css`'s own comment already gives for `--border`: a decorative marking that separates or distinguishes regions of a surface, carrying no meaning that depends on this particular value being the one that identifies anything, sits outside 1.4.11's scope, which reaches only graphical objects _required_ to understand content. The cells the hatch covers stay identifiable by their position in the grid and by whatever is or is not scheduled on them; the hatch reinforces that, it does not carry it alone. `theme.contrast.test.ts` gains no pairing for it. It still needs a dark value of its own, because the light theme's `rgba(214, 222, 231, 0.20)` is a pale grey that would all but disappear against a dark canvas; the dark theme instead washes the grid in `rgba(255, 255, 255, 0.06)`, a white hatch at low alpha rather than the light theme's grey one — the same light-to-dark substitution the shadow tokens above it already make, trading a tint calibrated for a light surface for one calibrated for a dark one instead of carrying either forward unchanged.

**Why it is this way:** A token added to `SURFACE_SAFE_TEXT` is only as trustworthy as the failure it fails to clear. The dark value has to be `#5B9BFF` and not the light theme's own `#0050A3`, for the reason above: the light hex measures 2.40:1 / 2.22:1 / 2.08:1 against `--background`/`--card`/`--muted` in the dark theme, each under the floor. Setting the _light_ value to `--accent-blue` itself (`#3E7BFA`, the value the design specifies and the one this token exists to avoid) would fail the light theme's own three checks the same way, reading `--accent-blue-strong on --background` at `3.88:1`, `on --card` at `3.88:1`, and `on --muted` at `3.64:1` — each under 4.5:1, and each the exact figure that makes `#0050A3` the value this token has to hold instead. Both checks live in `theme.contrast.test.ts`'s `SURFACE_SAFE_TEXT` suite, one triple of surfaces per theme.

**Wiki page this feeds:** Design-System.md

## Notification row and empty state: an accessible name for what the design only paints, and a ring derived rather than asserted

**Audience:** Contributors building anything else that lists a `NotificationView`, anyone touching `NotificationRow`'s kind-to-colour map or the notifications screen's empty state, or anyone adding another hand-built WCAG 1.4.11 boundary check to `theme.contrast.test.ts`.

**Public surface:** `NotificationRow` (`src/components/olive/notifications/notification-row.tsx`), taking `row: NotificationView`. `NotificationsEmpty` (`src/components/olive/notifications/notifications-empty.tsx`), taking no props. `src/app/(learn)/notifications/page.tsx`, an async server component that awaits `getNotifications(CURRENT_USER_ID, REFERENCE_NOW)` and switches between the two on `rows.length`. `theme.contrast.test.ts` gains one new `describe.each` block, "notification row unread ring," reusing its existing `paintedAlpha` and `compositeRatio` helpers rather than adding new ones.

**What a reader must understand:** `NotificationRow` is a `Link` laid out `36px 1fr auto`: an `aria-hidden` circle carrying the kind's icon as its first child, the body and time label, then a trailing chevron. `NotificationView['kind']` carries no colour or icon of its own — the same discipline `src/fixtures/notifications.ts`'s own comment already lays out for the fixture layer generally — so `NotificationRow`'s own `KIND_STYLE` constant owns that judgement call, the same way `LessonCard`'s `KIND_FILL` already does for lesson kinds one directory over: `due` → `doc` on `bg-destructive`, `lesson` → `video` on `bg-pill-blue`, `grade` → `check` on `bg-primary`, `message` → `mail` on `bg-pill-yellow`. Every fill is one of the four pairs `theme.contrast.test.ts` already audits for AA text contrast against a white glyph — raw `--olive` is not among them, at 2.50:1 against white, which is why `grade`'s disc fills with `--primary` (4.59:1) rather than the brand green directly.

Radius, padding, and the gap between the three grid areas are all matched by pixel value, not token name — the same substitution `LessonCard` and `ActivityFeed` already make for radius. The source design's row is `var(--r-lg)` on its own ladder (16px there, this app's `rounded-md`, not its own `rounded-lg`, which renders 20px), `padding: 12px 16px`, and `gap: 14px` — `py-3 px-4` and `gap-3.5`, not `px-3.5` and `gap-3`.

An unread row carries two independent layers, not one stacked class list, and the split is load-bearing rather than decorative. `cn()` is `twMerge(clsx(...))`, and `bg-card` and a second background-colour utility land in the same tailwind-merge conflict group — passing both on the same element silently strips the earlier one, regardless of which condition put it there. Passing `bg-card` unconditionally alongside `row.isUnread && 'bg-primary/6 ring-1 ring-inset ring-primary/40'` appended after it in the same `cn()` call would strip `bg-card` from every unread row entirely, falling back to whatever surface actually sits behind the `Link` — this page's `bg-muted` — rather than its own. The wash instead renders on a second element: an `aria-hidden` overlay `span`, absolutely positioned at `inset-0` with `-z-10`, and placed _last_ in the `Link`'s children (not first) specifically so the kind icon stays the link's reliable first child regardless of read state. `-z-10` alone does not guarantee "paints behind" — a negative z-index only does that within the nearest ancestor that actually forms a stacking context, the same fact `sidebar-rail.tsx`'s own overhanging tab documents at length — so the `Link` itself carries `relative isolate`, an explicit stacking context of its own, rather than leaning on some ancestor's unrelated `position` or `transform` to happen to supply one.

The ring's alpha is not the design's own 40%. At that value it measures 1.72:1 (light theme) and 2.50:1 (dark) against `--card` — both under WCAG 1.4.11's 3:1 floor for the visual information that identifies a non-text control's state, and the ring is this state's only colour-bearing indicator once the wash (below) is set aside. `theme.contrast.test.ts`'s "notification row unread ring" block asserts against 75 instead, the lowest whole percent that clears 3:1 in both themes, at 3.01:1 light and 5.54:1 dark. That check reads the alpha directly out of the literal `ring-primary/75` class in `notification-row.tsx` via the existing `paintedAlpha` helper (already used for `dropdown-menu.tsx` and `table.tsx`'s own composited surfaces), so lowering the class back towards 40 fails the suite instead of leaving it quietly wrong — and the component's own docstring deliberately does not restate that class as a literal string in prose, since `paintedAlpha`'s regex runs against the raw, uncommented-out file text and takes the first match it finds.

`compositeRatio(theme, foreground, surface, alpha, backdrop)` was built for a _text_ foreground sitting on a composited surface, not for a composited surface measured against the very backdrop it sits on — but a translucent boundary drawn with `ring-inset` is exactly that second case, and the arithmetic is identical once `foreground` and `backdrop` are the same token: `compositeRatio(theme, '--card', '--primary', alpha, '--card')` computes "the ring's own composited colour, contrasted against the plain `--card` immediately either side of it," reusing the existing helper rather than adding a second one that would duplicate it.

The wash (`bg-primary/6`) stays unaudited, the same way the video stage seek rail's own resting track stays unaudited a few blocks above it in the same file: at 6% it measures 1.08:1 light / 1.12:1 dark against `--card`, nowhere near 3:1. It is left that way on purpose, recorded rather than silently accepted — it is not this state's sole indicator, the ring already clears 3:1 on its own, and the visually-hidden "Unread." span (below) covers the fact for anyone the paint doesn't reach at all.

`NotificationsEmpty` reproduces the design's generic `.card` rule, not `.notif`'s — it is a standalone card, not a row in a list of them. `.card`'s radius is `var(--r-xl)` in the design's own scale, 20px there, which this app's ladder names `rounded-lg` (`rounded-xl` here would be 24px, one step too far) — the same translation `RightRailCard` and `video-stage.tsx`'s outer frame already make for the same design rule — and it takes `.card`'s `shadow-card-lg`, not `NotificationRow`'s own single-pixel hairline, because it is genuinely reproducing a different rule than the row does.

`NotificationsEmpty` renders whenever `rows` is empty. `getNotifications`'s `rows` holds every notification the learner has, read or unread — only `unreadCount` filters by read state — so an empty `rows` means the learner has no notification record at all, not merely that every one has been read; there is no third, distinct "nothing new" state for this component to reach for.

**Why it is this way:** Neither defect below is hypothetical: `bg-card` stripped on every unread row and a ring under 3:1 in both themes are the exact failure modes the two-layer split and the derived alpha exist to prevent, and neither is a defect a suite that never inspects the row's actual background composition or measures the ring against WCAG's non-text floor would catch. Both are fixed here the way the rest of this codebase's contrast work already is: derived and pinned to a test that fails without the fix, not asserted from a guess.

Every assertion behind this pair of components names the specific mutation it would catch. "Is a link to where the notification points" would fail against a `Link` whose `href` is hardcoded to `"#"`, reading `href="#"` where `href="/courses/crs_soc101"` is expected. "Announces unread rather than only tinting them" would fail if the visually-hidden "Unread." span were deleted, its computed accessible name reading "Assignment due in 2 hours Just now" with no "Unread" anywhere in it. "Says nothing about unread on a row that has been read" pins the mirror condition — rendering the span unconditionally rather than gating it on `row.isUnread` would fail the read-row test instead while leaving the unread-row test unaffected, confirming the two pin opposite conditions rather than one vacuously implying the other. The four `it.each` fill assertions would all fail together if `KIND_STYLE`'s four circle classes were shuffled one step over — each case checks its own kind's fill, not merely that _some_ audited class exists somewhere in the row.

The "hides the kind icon" assertion is provably insufficient if written as `container.querySelector('[aria-hidden="true"] svg')`: that query asks whether _any_ `aria-hidden` ancestor anywhere in the row contains an `<svg>`, not whether the kind icon specifically is hidden, so moving `aria-hidden` from the kind circle onto a new wrapper around the trailing chevron instead would still pass it. Reading `screen.getByRole('link').firstElementChild` and asserting directly on that element closes the gap: the same mutation now fails, reading `null` where `aria-hidden="true"` is expected, because the kind icon is structurally guaranteed to be the link's first child — the wash overlay renders last, not first, for exactly this reason.

A ninth test, "stays opaque on its own card surface even when unread," catches the class-stripping defect directly: `expect(screen.getByRole('link').className.split(' ')).toContain('bg-card')` on an unread row. Reproducing the original bug — appending `bg-primary/6` back into the same `cn()` call as `bg-card` — would fail it immediately, the class list no longer including `bg-card`.

`theme.contrast.test.ts`'s "notification row unread ring" block would fail the same way if `notification-row.tsx`'s class were lowered back to `ring-primary/40`, the design's own value: `ring-primary` at 40% on `--card` measures 1.72:1 in the light theme and 2.50:1 in the dark, both under the asserted 3.

`notifications-empty.test.tsx`'s two assertions hold independently: swapping the heading copy would fail only "says the learner is caught up," and adding a `<button>` back would fail only "offers no control."

**Deviation from the source design — a visually-hidden "Unread" span:** the design carries unread state only as the wash, ring, and bold text described above. `NotificationRow` adds a `sr-only` "Unread." span, first inside the row's text column and so first in the link's accessible name — the kind circle sits ahead of it in the DOM but is `aria-hidden` and contributes nothing to that name. It is content the design does not have, because none of its three paint-only signals reaches a screen reader and two of the three fail WCAG 1.4.11 outright. This is an addition made for a stated accessibility reason, not a gap left by an unfinished read of the design.

**Deviation from the source design — the unread ring's alpha:** the design's own value is 40%. `NotificationRow` paints 75% instead, derived rather than chosen (see above) because 40% fails WCAG 1.4.11's 3:1 non-text floor in both themes and the ring is this state's only colour-bearing indicator.

**Deviation from the source design — `--primary`, not `--olive`, for the wash and ring:** the design's own unread wash is `rgba(81,182,136,…)` — `--olive`, carried verbatim by this app. Neither the wash nor the ring paints under a white glyph, so the usual reason this codebase reaches for `--primary` over `--olive` (`--olive` fails WCAG AA behind white text, `theme.css`'s own comment on the token) does not apply here. The actual reason is a ceiling, not a text-contrast rule: `--olive` composited at _any_ alpha up to and including 100% (i.e. painted fully opaque) measures only 2.50:1 against light `--card` — already the figure `theme.css` records for `--olive` against white generally — which is under the 3:1 floor this ring has to clear regardless of alpha. No amount of `--olive` could ever pass the check above in the light theme; `--primary`'s own opaque ceiling is 4.59:1, which is what gives the derivation in "Why it is this way" room to find a passing alpha at all.

**Deviation from the source design — no "Show recent" button:** the source design's own empty state carries a button that toggles its mock data into a fake non-empty list. `NotificationsEmpty` does not reproduce it: `getNotifications` has no "recent" notion separate from `rows` itself, so the button would have nowhere real to lead.

**Deviation from the source design — no "Mark all as read" button:** the design's notifications screen header carries this control. It is omitted from `src/app/(learn)/notifications/page.tsx`: it writes, `readAt` is a fixture fact rather than client state, and there is no mutation behind `getNotifications` for a button here to call.

**Wiki page this feeds:** Architecture-Overview.md

## The Calendar primitive: a modifier-to-data-attribute bridge the library doesn't provide on its own

**Audience:** Contributors building the planner's right rail, or anyone adding another `react-day-picker`-backed primitive to `src/components/ui/`.

**Public surface:** `Calendar` in `src/components/ui/calendar.tsx`, wrapping `react-day-picker`'s `DayPicker` (10.0.1) and `date-fns` (4.4.0). Signature is `Calendar(props: React.ComponentProps<typeof DayPicker>)`, so every `DayPicker` prop — `month`, `mode`, `modifiers`, `disabled`, `today`, and the rest — passes straight through.

**What a reader must understand:** `react-day-picker` 10.0.1's own DOM does not expose a caller's custom `modifiers` at all: its source — `helpers/createGetModifiers.js` and `helpers/getClassNamesForModifiers.js` — shows a custom modifier only ever turns into an entry in a day cell's `className` list, never a `data-*` attribute, regardless of what a prior major version's behaviour might suggest. The library's own `Day` component (`components/Day.js`) destructures `modifiers` off its props specifically so it never reaches the DOM: `const { day, modifiers, ...tdProps } = props; return React.createElement("td", { ...tdProps })`. `DayPicker.js` writes eight fixed attributes onto each cell itself — `data-day` and `data-month` identify the cell, then six flag-keyed ones, `data-selected`, `data-disabled`, `data-hidden`, `data-outside`, `data-focused`, `data-today` — and nothing keyed off a caller's own modifier name.

`Calendar` closes that gap with its own `CalendarDay`, passed to `DayPicker` as `components={{ Day: CalendarDay, ...components }}` — the caller's own `components` spread after it, so a caller can still replace any part DayPicker exposes, `Day` included. It takes the `modifiers` object DayPicker already computed for a given cell and, for every entry that's `true` and isn't one of DayPicker's own nine internal flags (`disabled`, `hidden`, `outside`, `focused`, `today`, `selected`, `range_start`, `range_middle`, `range_end`), writes a `data-<kebab-case-name>` attribute onto the cell — `hasEvent: true` becomes `data-has-event="true"`, the same shape `data-slot` already establishes across this directory, so a caller can dot a day with `[data-has-event="true"]` in CSS rather than reaching into `react-day-picker`'s own class-name API. Six of the nine excluded keys (everything but the three `range_*` ones) coincide exactly with attributes DayPicker already writes onto the same cell through its own dedicated props — excluding them avoids a pointless duplicate assignment, not a value conflict, since both sides always compute the same boolean. The three `range_*` keys are not natively exposed as attributes at all; excluding them is a deliberate choice to keep this generic dot-a-day mechanism from also becoming the public surface for `react-day-picker`'s own selection vocabulary, which nothing in this component's required scope exercises or tests.

`classNames` maps four keys to Olive tokens, merged so a caller's own `classNames` prop still overrides any one of them: the weekday header (`UI.Weekday`) gets `text-muted-foreground-subtle text-[10px] font-bold`; a plain day cell (`UI.Day`) gets `text-xs rounded-xs`; an outside-month day (`DayFlag.outside`) adds `text-muted-foreground-subtle`; today (`DayFlag.today`) adds `bg-pill-blue text-pill-blue-foreground` — never `--accent-blue`, which measures 3.88:1 against `--background`/`--card` and fails AA behind text, the same reason the lecture pill and the planner's hour gutter both reach past it already. `showOutsideDays` defaults to `true` and `weekStartsOn` defaults to `1` (Monday), both still overridable by a caller — and both are genuine departures from `DayPicker`'s own defaults, not restatements of them: with `showOutsideDays` left unset, `!showOutsideDays` reads `true` for `undefined`, so an outside day is hidden — rendered as an empty cell with no day number — unless something sets it explicitly, which is exactly what this wrapper does by default.

**Why it is this way:** A test asserting a specific `data-<modifier>` attribute shape is only as trustworthy as what it is checked against — a documented API or a prior major version's behaviour is not the same claim as what the installed package actually renders. `react-day-picker` 10.0.1's own source (`getClassNamesForModifiers.js`, `createGetModifiers.js`, `components/Day.js`, `DayPicker.js`) and a real render's `container.innerHTML` agree: no native `data-<modifier>` attribute exists at all in this major — the shape exists only because `CalendarDay` produces it. `calendar.test.tsx`'s "marks the days a modifier names" assertion accordingly pins behaviour this wrapper owns, not a description of `react-day-picker` itself.

Two more gaps are provable under deliberate mutation, not by inspection alone. First, "renders the month it is given as a grid" — `getByRole('grid')` and `getByText('20')` against `<Calendar month={MAY} />` — would stay unaffected even with `month` never reaching `DayPicker` at all: dropping the `{...props}` spread from `Calendar` leaves that assertion passing, because whatever month a clock happens to land on nearly always has a 20th too, and `getByRole('grid')` is true of any month `DayPicker` renders — silently missing the exact defect the assertion exists to catch. Adding `expect(screen.getByText('May 2026')).toBeInTheDocument()`, which pins the month by its caption rather than by a date nearly every month shares, closes the gap: that same mutation now fails this test too. Second, a `.not.toHaveAttribute('data-hidden', 'true')` check alongside "shows the surrounding month's days"' text-content assertion would be redundant rather than load-bearing: no mutation confined to this file can make those two disagree, because `DayPicker` derives a hidden cell's empty content and its `data-hidden` attribute from the same internal flag, and `CalendarDay` touches neither. That check is omitted rather than kept as one that could never independently fail, with the reasoning recorded as a comment at the test's call site.

Every token swap and defaulted prop above is independently load-bearing. Swapping `today`'s classes for `bg-accent-blue text-white` — a real, differently-named token pair, not a typo — passes `theme.test.ts`'s own colour-literal scan untouched (it only catches a hex or `rgba()` written straight into an arbitrary-value class, not a semantically wrong token) and is caught only by this file's own "marks today with the audited pill-blue pair" test. Dropping `rounded-xs` from the day-cell classes, dropping `font-bold` from the weekday-header classes, swapping `text-muted-foreground-subtle` for the real but different `text-muted-foreground` on outside days, breaking the kebab-case conversion so `hasEvent` produces `data-hasevent` instead of `data-has-event`, and hard-coding `showOutsideDays={false}` each isolate to exactly the one test built to catch it. Dropping `weekStartsOn`'s passthrough would fail two tests at once — the Monday-order assertion directly, and the outside-days test's own `toHaveTextContent('27')`, because that test locates its target cell by being the grid's first outside cell, which only lands on 27 April when the grid actually opens on a Monday.

**Wiki page this feeds:** Design-System.md

## Score ring and progress chain: a numeral that survives every state, and a connector rule read off the real markup, not just its CSS

**Audience:** Contributors composing the gradebook screen out of `ScoreRing` and `ProgressChain`, or reusing either component's colour-token substitutions elsewhere.

**Public surface:** `ScoreRing` (`src/components/olive/grades/score-ring.tsx`), taking `value: string`, `label: string`, and `tone?: 'default' | 'yellow'`. `ProgressChain` (`src/components/olive/grades/progress-chain.tsx`), taking `nodes: readonly ChainNode[]` and `progressPercent: number`, reusing `ChainNode` from `src/server/queries/gradebook.ts` rather than declaring a second shape for it.

**What a reader must understand:** `ProgressChain`'s node reuses `course-journey.tsx`'s colour rulings exactly — `done` is `bg-primary text-primary-foreground`, `available` is `bg-accent text-primary-strong`, `current` is `bg-pill-yellow text-pill-yellow-foreground` — for the reasons that file's own doc comment already gives at length: `--olive` is 2.50:1 against white and 2.22:1 on `--olive-pale`, under both the 4.5:1 text floor and the 3:1 non-text floor a filled node has to clear, and `--card` is a token `.dark` redefines, so a pale wash composited over it (the design's literal `#FFF7DC` fill for `current`) reads as a muddy yellow there. What this node does not reuse is the journey's border: the design's own `.progress-chain .node` carries a 2px `border-color` that changes per state (`var(--olive-mint)` default, `var(--accent-yellow)` current, `var(--line)` locked) — reproducing any of those literally would reintroduce the exact brand-fixed-token-on-a-moving-surface problem the fill substitutions above exist to avoid, for a ring that carries no text of its own to fail a contrast floor over, so no state here carries a border at all.

Every node shows its ordinal, in every state, including `done` — the one place this component does not mirror the journey's node exactly, which swaps a `done` or `locked` unit's numeral for a check or a lock icon instead. `GradesScreen`'s own real markup in the source handoff (`screens-more.jsx`, not just its CSS) settles this directly: it renders seven nodes — five `done` (`[2, 3, 4, 5, 6].map(...)`), one `current` (`7`), one `locked` (`8`) — and every one of the seven, `done` included, is a bare `<div className="node done">{n}</div>` holding its numeral, never a checkmark. It is also load-bearing rather than cosmetic. `progress-chain.test.tsx`'s "reads left to right, unlike the journey which climbs" reads a rendered unit's own ordinal out of the chain's first list item as its proof of read order — the fixture's first node is `done` — and a done node with no numeral in the DOM at all would leave that assertion nothing to find. Swapping the numeral for a check on `done` would fail for exactly this reason: `screen.getAllByRole('listitem')` still returns the node's own `<li>` (its `aria-label` is unaffected by what its `aria-hidden` child renders), but `within(items[0]!).getByText('1')` then throws, unable to find any element with that text.

A connector is solid (`bg-primary`) when the node — or, for the two connectors touching the caps, the nearest real node — to its left is `done`, and dashed (`border-dashed border-secondary`) otherwise. This, too, is read off `GradesScreen`'s actual markup rather than inferred from `.progress-chain`'s CSS alone: every `.ln` between two `done` nodes there is solid, and so is the one connector leading directly out of the last `done` node into the `current` one — progress reads as having reached the learner's current position, not stopping one node short of it — while every connector after that, including the one running into the summit cap, is dashed. The two cap connectors extend the same left-node rule to the two ends of the chain: solid out of the start flag only if the first unit is already `done`, solid into the summit only if the last one is. The design's third connector variant, `.ln.dim` — a solid, pale fill distinct from both the plain solid rule and the dashed one — is not reproduced; nothing in `GradesScreen`'s own markup ever reaches for it either, so there is no real instance of it to match. `border-secondary` reproduces the dashed rule's literal `border-top: 2px dashed var(--olive-pale)` the same way `ScoreRing`'s default border does below: `--secondary` (`#8EDAB7`) is the exact hex of `--olive-mint`, but it is the token `.dark` redefines, so a segment ahead of an unfinished unit does not stay a brand-fixed pale mint on a card that has gone dark.

`ScoreRing`'s dashed border makes the same kind of substitution, for the same reason, on both tones. `tone="default"` is `border: 3px dashed var(--olive-pale)` in the design; `--olive-pale` (`#E6F5EE`) and this codebase's semantic `--accent` share the exact same light-mode hex, so the substitution changes nothing today, but `--accent` is the token `.dark` redefines (`#1E2E27`) while `--olive-pale` carries no `.dark` value of its own and would stay a pale mint ring forever on a card that has gone dark around it — the same reasoning `course-journey.tsx` already applies to its `available` node's own border. `tone="yellow"` is `border-color: var(--accent-yellow)` in the design; `--pill-yellow` is the exact same colour, brand-fixed and self-contained rather than composited over a surface that moves, the same audited replacement `current`'s node already reaches for in both components. The ring's label pill uses `bg-accent-navy` with literal `text-white` rather than a `--*-foreground` token pair, reproducing the design's own `color: #fff` directly: `--accent-navy` (`#011948`) is close enough to black that white against it measures roughly 17:1, computed the same way `theme.contrast.test.ts` computes every other pair in this codebase, far past the 4.5:1 AA floor with no ambiguity for a token swap to resolve. It is not added to that suite's `TEXT_PAIRS` list, the same precedent `video-stage.tsx`'s own `bg-video-frame text-white` already sets for a literal white on a fixed near-black surface — that list exists for pairs close enough to a floor that a later hex change could silently cross it, which a margin this wide makes moot.

`ProgressChain`'s progress pill reuses `Badge`'s `grey` variant (`bg-pill-grey text-pill-grey-foreground`), matching the design's own literal `<span className="pill pill-grey">Course progress: 70%</span>` rather than inventing a new pairing. Neither component reaches for any of this app's `--radius-xs` through `--radius-xl` ladder at all: every radius either component uses is a full circle (the 76px ring, the 32px node, both `rounded-full`/50%) or a full pill (`Badge`'s own `rounded-full`), and neither is a rung on that stepped ladder to mismatch by reading across it — the "match by pixel value, not token name" rule this codebase enforces elsewhere has nothing to apply to here, because there is no design `--r-*` value being reproduced at either size.

**Why it is this way:** The `it.each` fill test's assertion is only sound once scoped to the node's own element. A container-wide query, `container.querySelector('.bg-primary')` against the whole rendered tree, is meant to prove a `done` node fills `bg-primary`, but a `done` node's own leading and trailing connectors are _also_ `bg-primary` (a connector is solid exactly when the node it touches is done), so a container-wide query finds a real element and passes regardless of what the node itself renders: breaking `NODE_STYLE.done` to `bg-destructive text-white` and running `progress-chain.test.tsx` against that container-wide version produces no failure at all — the exact false-pass this codebase's own documentation elsewhere warns is possible. Scoping the assertion to the node's own `<li>` — `screen.getByRole('listitem').querySelector(...)`, since connectors are `aria-hidden` and excluded from that query — closes the gap: the same mutation now fails correctly, isolated to "fills a done node from an audited pair" alone.

Every other assertion in both files is similarly load-bearing on its own. `STATE_LABEL.current` renamed from `'In progress'` to `'Ongoing'` would fail only "lists one item per unit, naming each unit and its state." Dropping `aria-hidden="true"` from `Connector` — so the four connector `<li>`s become accessible list items too — would fail widely, past the item-count test into every other assertion that depends on there being exactly three real nodes. Rendering `nodes` reversed, the journey's own approach, would fail two tests: "reads left to right, unlike the journey which climbs" (its whole reason for existing) and, as a genuine second effect rather than a coincidence, "draws a connector solid behind a done unit and dashed ahead of an unfinished one" — reversing the array also reverses which end the solid segment starts from. Hardcoding the progress pill's text to always read `0%` would fail only "shows the course progress it was given." The `current`, `available`, and `locked` fills would each fail their own `it.each` case if broken to `bg-destructive text-white` in turn — none of them shares a connector's colour the way `done` does, so the container-wide version of this test (before the scoping fix above) is already sound for these three; only `done` needs the fix. The connector rule itself would fail the connector test under two independent mutations: forcing `solid` to always be `true`, and reading it off the node to the _right_ of a connector instead of the left. Changing `NODE_STYLE.done` to the design's own literal `bg-olive text-white` — the exact substitution the fill audit above exists to prevent — would fail two tests together: "fills a done node from an audited pair" and "never reaches for --olive behind a numeral or a check."

`score-ring.test.tsx`'s four assertions are similarly independent. Removing `aria-label={label}` from the group would fail all four tests at once, since `screen.getByRole('group', { name: ... })` can no longer find the element by name at all. Removing `{value}` from the rendered output would fail only the two tests that check the value's own text content, leaving the two border tests unaffected. Breaking `TONE_BORDER.default` and `TONE_BORDER.yellow` in turn would each fail only its own tone's border test.

**Deviation from the source design — the score ring's value keeps one font size:** the design's own two ring instances hand-tune the value's `font-size` per string — 18px for `"B+"`, 14px for `"In-progress"`, with the label's `margin-top` adjusted alongside it (4px and 6px respectively) — rather than deriving either from anything the component itself could read. `ScoreRing` takes a generic `value: string` with no signal for which of a course's several figures it is, and guessing a length threshold to swap sizes would be a fragile heuristic standing in for information this component does not have; it renders every value at 18px and lets a longer one wrap onto a second line inside the circle instead.

**Wiki page this feeds:** Design-System.md

## The week accordion and the gradebook screen: one shared disclosure root, and a table whose numbers come from the rule that actually paints them

**Audience:** Contributors touching the gradebook screen (`/grades`), or building another week-by-week or item-by-item table off `GradeWeekView`/`GradeItemView`.

**Public surface:** `GradeWeek` and `gradeWeekAccordionValue` (`src/components/olive/grades/grade-week.tsx`), the first taking `week: GradeWeekView`, the second `weekNumber: number`. `GradesPage` (`src/app/(learn)/grades/page.tsx`), consuming `getGradebook` and `defaultGradebookCourseId` from `src/server/queries/gradebook.ts`, and composing `GradeWeek` with the already-built `ScoreRing` and `ProgressChain`.

**What a reader must understand:** `GradeWeek` renders a single `AccordionItem` and nothing that owns disclosure state of its own — it is meant to sit inside a caller-provided, shared `Accordion type="multiple"` root, the one `GradesPage` stands up around its whole week list. A private `Accordion` per week would render correctly but break keyboard navigation: Radix's roving tabindex — the ARIA APG accordion pattern's `ArrowUp`/`ArrowDown`/`Home`/`End` behaviour across a set of headers — only works within one shared root. Five private roots would leave every week's trigger reachable only by `Tab`, with the arrow keys and `Home`/`End` doing nothing at all — true in a real Chromium session with Playwright (`e2e/grades.spec.ts`), though not in a jsdom unit test, since nothing in `@testing-library/react` exercises Radix's own keyboard wiring. `gradeWeekAccordionValue(weekNumber)` is exported so `GradesPage` can build the shared root's `defaultValue` and so `grade-week.test.tsx` can stand up the minimal version of that same root around the component in isolation — required regardless of the keyboard question, since Radix's `AccordionItem` throws outside an `Accordion` ancestor. A pending week (`percent: null`, `isPassing: null`) shows an em-dash where its percentage would be and carries no pass badge at all — `WeekVerdict` returns `null` rather than a placeholder third state — and a pending item (`points: null`) shows the literal string `"Not yet graded"` in its Grade cell rather than `0`, with an em-dash in Percentage, Status, and Feedback; Range and Weightage stay populated regardless, since `GradeItemView` never nulls either field.

Every number on the container and the table is taken from the specific design rule that draws it, not from a neighbouring token of the same name. `.grade-week`'s radius is the design's `var(--r-lg)`, 16px on its own ladder; this app's re-derived ladder names that same 16px `rounded-md`, not its own `rounded-lg` (20px) — the identical re-derivation `LessonCard` and `NotificationRow` already carry out for the same token. `.grade-table`'s radius is a literal `10px`, not one of the design's own `--r-*` tokens, and 10px lands on no step of this app's ladder (8, 12, 16, 20, 24) — written as `rounded-[10px]`, an arbitrary value rather than rounded to whichever step sits nearest, the same choice `ContinueStrip` and `CourseListRow` already make for their own off-ladder literals. Every spacing figure that does land on this app's own 4px scale exactly — the container's `12px 18px` padding, the trigger's `10px` gap, the right-hand cluster's `14px` gap, the table's `10px` top margin, cell padding of `10px 8px` widened to `14px` on a row's first and last cell — is written as the matching Tailwind step (`py-3`, `px-[18px]`, `gap-2.5`, `gap-3.5`, `mt-2.5`, `py-2.5 px-2`, `first:pl-3.5 last:pr-3.5`) rather than an arbitrary value, since Tailwind's own scale already lands on all of them. The shared root's own default per-item bottom border (`border-b border-border`, cancelled only on the last item by `AccordionItem`'s own `last:border-b-0`) is cancelled unconditionally instead, `border-b-0` on every `GradeWeek`: `.grade-week` is an independently rounded, gapped card in the design, not a seam in one connected list, so every item needs the cancellation the shared primitive's own default only gives the final one.

Colour substitutions follow the same per-rule discipline rather than a blanket rule of thumb, and the week header's own verdict word is where that discipline matters most. `.grade-table .badge-pass`'s green text rule is scoped to `.grade-table` in the design's own CSS — the item rows — and the week header's own `.badge-pass` sits inside `.right`, outside `.grade-table` entirely, so it never matches that selector and inherits `.right`'s own plain `color: var(--ink)` instead. Reading the cascade by selector alone rather than by rule name invites a specific mistake: painting the word `text-primary`/`text-destructive` — the same pairing `ScoreRing` and `ProgressChain` use for their own fills — looks like the obvious substitution, but neither token clears the 4.5:1 text floor on this component's own two backgrounds. Measured directly, `--primary` is 4.31:1 on `--muted` and 3.63:1 on `--border`, `--destructive` is 3.94:1 on `--border` — every one under AA, and week 3 opens by default, so the worst of those would paint on first load. The word is `text-foreground` instead, both because that is what the design's own cascade actually resolves to and because `--foreground` clears AA on both backgrounds by a wide margin (15.83:1 and 13.32:1 in the light theme). The circle behind the check or cross still fills `--primary`/`--destructive`: a filled icon is a non-text UI indicator under WCAG 1.4.11, which needs only 3:1, and both tokens clear that against both backgrounds — audited directly in `theme.contrast.test.ts`'s "grade week verdict badge" block rather than left to drift. `--border` appears in that file's `TEXT_PAIRS` list for the first time here too: everywhere else in this codebase it is only ever a 1px hairline, which is why `theme.css`'s own comment says WCAG 1.4.11 doesn't apply to it, but `GradeWeek`'s open state paints it as a full container background with real text sitting on it, which does need the ordinary 4.5:1 floor. Every other substitution follows the same discipline: `.grade-week`'s real background pair is not its own plain `#ECEFF3` — `GradesScreen`'s actual markup overrides it inline, `#DDE2E8` open and `var(--bg-panel-2)` closed — and neither literal has an exact token: `#DDE2E8` is closest to `--border`, `#F4F6F8` is closest to `--muted`. The header row's `--bg-panel` (`#F6F8FA`) matches `--muted` exactly, no approximation needed. `--ink` (`#1C1C28`) and `--ink-mid` (`#555770`) match `--foreground` and `--muted-foreground` exactly; `--ink-soft` (`#333333`) has no exact match and is mapped to `text-foreground`, the same choice `ActivityFeed` already makes for the identical design token on its own body text; `--line-soft`, the design's row-divider colour, has no token at all and is left to `TableRow`'s own default `border-border`.

One choice departs from what the design's own markup literally repeats: an item row's own verdict paints only the coloured check-or-cross chip, with the word carried in `aria-label` rather than a second visible "Passed"/"Not passed" — see the deviation below. This is load-bearing, not stylistic: `week()`'s default item stays `isPassing: true` even in the test that overrides only the week's own verdict to `null`, so an item badge that repeated the word "Passed" would fail "gives a pending week no pass badge at all" outright. The item table's own Percentage column rounds to a whole percent exactly the way the trigger does — no deviation there. Keeping one decimal place there would only be needed to dodge a collision between the week header's rounded 95% and a same-valued item's own 95%; the default item fixture instead scores 36/40 (90%), a value nothing else on the same render coincides with, so the table matches the design's own pre-rounded whole-percent format with no such collision to route around.

**Why it is this way:** `grade-week.test.tsx` carries seven assertions, two of which close real gaps and pin the fix above; each is independently load-bearing against a targeted mutation. Renaming the trigger's week label to the bare word `"Week"` would fail only "names the week and rounds its percentage for display"; dropping `Math.round` from the trigger's percentage instead fails that same test's other assertion. Renaming the `Grade item` column to `Item` would fail only "renders a real table with a header row"; swapping the name cell's `item.name` for `item.categoryName` fails that same test's other assertion. Changing the pending Grade cell from `'Not yet graded'` to `0` would fail only "shows an ungraded item as pending rather than as a zero"; changing the pending item's em-dash Percentage to the literal `'0%'` fails that same test's other assertion. Removing `WeekVerdict`'s `isPassing === null` guard would fail only "gives a pending week no pass badge at all," and loosening the word's own ternary to `isPassing !== false ? 'Passed' : 'Not passed'` (guard still removed) flips which half of that same test fails, confirming both halves are independently load-bearing. Hardcoding the badge word to always read `'Passed'` would fail only "labels a failing week."

A sixth test, "shows a graded item its own grade, range, percentage, status, weightage, and feedback, in column order," closes a real coverage gap: nothing before it asserted a graded item's own Grade, Status, Range, Weightage, or Feedback cell at all, and it does so by reading every cell in DOM order and comparing the whole array — `screen.getByRole('cell', { name: X })` alone would miss a positional swap, since that query only proves a cell with that text exists somewhere in the row, not where. Four mutations name exactly what this closes: making `ItemVerdict` return `null` unconditionally would fail only the new test, on its `getByLabelText('Passed')` assertion. Swapping the Range and Weightage cells' own content (not merely their position — a pure `<TableCell>` reorder passes the row's own accessible-name-based queries unchanged, since neither cares which column a matching cell sits in) fails the same test on the ordered-array comparison, reading `'0 - 40'`/`'40%'` swapped in the received array. Hardcoding Feedback to the em-dash fails the same way, `'In-depth analysis'` replaced by `'—'` in the array. Rendering `item.pointsPossible` instead of `item.points` for a graded item fails the same way, `'36'` replaced by `'40'`. A seventh test, "keeps the week badge word in --foreground, not --primary or --destructive," pins the contrast fix directly: changing the word's class back to the conditional `text-primary`/`text-destructive` pairing would fail only that test — nothing else in the file asserts on that span's own class list, so this regression would otherwise be invisible.

The keyboard fix itself needs a real browser to prove, which is what `e2e/grades.spec.ts` is for: it focuses the first week's trigger, presses `ArrowDown`, and expects the second trigger focused, then `End` and `Home` for the last and first. Changing `grade-week.tsx` and `page.tsx` to a five-private-roots version fails exactly as predicted: `expect(locator).toBeFocused()` times out on the second trigger, logging `"unexpected value \"inactive\""` — `ArrowDown` does nothing, focus stays on the first header.

`theme.contrast.test.ts` carries two new pairs run in both themes — `['--foreground', '--muted']` and `['--foreground', '--border']` in `TEXT_PAIRS` — and a "grade week verdict badge" block checking `--primary`/`--destructive` against `--muted` and `--border` at the 3:1 non-text floor. These protect the token _values_ going forward, not this component's own classes — a future edit to `--primary`'s or `--border`'s hex that drops either pairing under its floor fails this suite even if `grade-week.tsx` itself never changes again. Changing `--primary` in `theme.css` from `#178654` to `#E0E4E8` would fail seven assertions: the two new "grade week verdict badge" checks for `--primary` (against `--muted` and against `--border`), alongside five pre-existing assertions that already read `--primary` for unrelated reasons — three from the focus indicator (one per surface in `SURFACES`), one from `--primary-foreground`/`--primary` in `TEXT_PAIRS`, and one from the notification row's unread ring.

**Deviation from the source design — an item row's verdict carries no visible "Passed"/"Not passed":** `GradesScreen`'s own markup repeats that word — via `it.status`, always `"Passed"` in the mock — once per graded row, directly beside the identical word its own week header already shows once for the whole week. `GradeItemRow` paints the same coloured check-or-cross chip the design does but carries the word only in the chip's own `aria-label`, not as a second line of visible text: reproducing the repeat literally means a multi-item week states "Passed" as many times as it has items, indistinguishable at a glance or by screen reader from the week's own single verdict a few pixels above, and — provably, not just plausibly — `grade-week.test.tsx`'s own "gives a pending week no pass badge at all" fails against a literal reproduction, because its default item fixture stays `isPassing: true` even when the test overrides only the week's own verdict to pending.

**Wiki page this feeds:** Design-System.md

## The planner event card and the current-time marker: geometry it is handed, colours it does not invent

**Audience:** Contributors building the planner's hour grid around `PlannerEventCard`/`NowLine`, or anyone extending `PlannerEvent` (`src/server/queries/planner.ts`) with a field either component should start reading.

**Public surface:** `PlannerEventCard` (`src/components/olive/planner/event-card.tsx`), taking `event: PlannerEvent`. `NowLine` (`src/components/olive/planner/now-line.tsx`), taking `topPx: number` and `timeLabel: string`.

**What a reader must understand:** `PlannerEventCard` performs exactly one piece of arithmetic — turning `event.column`/`event.columnCount` into `left: ${(column / columnCount) * 100}%` and `width: ${100 / columnCount}%` — everything else it paints (`top`, `height`, every label) is handed to it verbatim by `getPlanner`/`layoutDayEvents`. The design's own `.event` rule places a single lane with a fixed `left: 52px; right: 10px` relative to the whole day column; that is a different job — positioning one event's lane inside the grid — done by whatever renders the hour grid around this card, not by the card itself, which only ever divides its own lane among the events sharing it.

Every kind gets one of `Badge`'s already-audited variants, never a raw token: `lecture` → `blue` (`--pill-blue`), `lab` → `green` (`--primary`), `exam` → `red` (`--destructive`), `assignment-due` → `yellow` (`--pill-yellow`). The card's `aria-label` — `` `${timeLabel}, ${kindLabel}, ${title}, ${courseCode}` `` — restates the same four facts the card already paints as visible text, in reading order, rather than leaving the accessible name to the browser's default every-descendant computation.

`NowLine` renders one row — a pill carrying the time, a dot, and a dashed rule — positioned by the single `topPx` `deriveNowLine` computes, and is never `aria-hidden`: the label it carries is the only place the current time is drawn anywhere on the screen, unlike every other pixel of the marker, which is decoration a screen reader has no reason to reach.

Radius is `rounded-md` (16px) for both the design's `.event { border-radius: var(--r-lg) }` and this app's own re-derived ladder: the design's own scale runs `--r-xs` 6, `--r-sm` 10, `--r-md` 12, `--r-lg` 16, `--r-xl` 20, and this app's is `rounded-xs` 8, `sm` 12, `md` 16, `lg` 20, `xl` 24 — the same re-derivation `LessonCard` and `GradeWeek` already carry out for the same token, offset one step past `xs` rather than matched by name. Every spacing figure that lands on this app's own 4px scale is written as the matching step, taken from `.event`/`.row1`/`.org`/`.now-line`, not a sibling component's rule: the card's `10px 14px` padding is `py-2.5 px-3.5`, `.row1`'s `8px` gap and `6px` bottom margin are `gap-2`/`mb-1.5`, `.org`'s `4px` top margin is `mt-1`; `.now-line`'s `8px` inset is `left-2 right-2`, its dot's `10px` square is `h-2.5 w-2.5`, and its label's `4px 10px` padding is `py-1 px-2.5`. That padding is not `.now-line .label`'s own `3px 8px` rule in `screens.css` — that class is declared but never attached to anything the mock renders, so it paints nothing. The number instead comes from the inline style on the mock's actual time-label `div` (`screens-more.jsx`), the element that really renders the time.

**Why it is this way:** Every colour substitution here is measured, not assumed, using the same sRGB-relative-luminance arithmetic `theme.contrast.test.ts` runs. The design's `.type-lecture` paints `--accent-blue` (`#3E7BFA`), 3.88:1 against white — under WCAG AA's 4.5:1 text floor, and the exact figure `theme.css`'s own comment on the token already records. `.type-lab` paints `--olive` (`#51B688`), 2.50:1 — the same figure `theme.css` records for the token generally. `Badge`'s `blue` variant (`--pill-blue`, `#0050A3`) measures 7.85:1 against white; its `green` variant (`--primary`, `#178654`) measures 4.59:1, matching `--primary-foreground`/`--primary`'s existing `TEXT_PAIRS` entry. Both already clear AA before this component exists — `theme.contrast.test.ts` asserts both pairs in both themes, so a future edit to either hex that drops it under 4.5:1 fails that suite regardless of whether this file changes again.

`.now-line`'s three elements are `--accent-red` (`#E73D3E`) in the design, 4.09:1 against white — also under the 4.5:1 text floor the pill's own time label needs, and `theme.css`'s own comment on `--destructive` states exactly why the two tokens differ: "`--destructive` carries text, so it is a shade deeper than the raw `--accent-red`, which stays for dots, rails, and badges without text." `--destructive`/`--destructive-foreground` measures 4.98:1 in the light theme and 5.68:1 in dark — both recomputed directly, both already covered by `TEXT_PAIRS`' own `['--destructive-foreground', '--destructive']` entry in both themes.

Both components' assertions are independently load-bearing against the mutations below. This list documents what each assertion catches, not a claim that nothing else could slip past these tests; a mutation nobody thought to write proves nothing either way.

Two of the mutations below expose a real gap in the fixtures, not just in the component. The two original width tests put `column: 0, columnCount: 1` and `column: 1, columnCount: 2` — in both, `columnCount` is exactly `column + 1`, so `width` (`100 / columnCount`) lands on the same number `left` (`column / columnCount * 100`) already produced by a different computation, from a different field. `width: 100 - left` — reusing the left percentage instead of computing width independently — and hardcoding both values off a `column === 0` ternary that never reads `columnCount` at all each reproduce both original tests' expected numbers exactly, as the table below shows. Neither is caught until a third fixture exists where an interior column — neither first nor last — carries its own `columnCount`: column 2 of 4, where `left` (50%) and `width` (25%) come from genuinely different arithmetic and neither wrong formula produces either number.

| Mutation                                                                                                 | Result                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `left` hardcoded to a constant `'0%'`                                                                    | Both "takes half the width and shifts right when one event collides" and "computes left and width independently for an interior column" fail                                                                                                             |
| `topPx`/`heightPx` swapped in the style object                                                           | Fails only "positions itself from the geometry it is given"                                                                                                                                                                                              |
| `aria-label` built from raw `kind` instead of `kindLabel`                                                | Fails only "is a link carrying the time, the kind, and the title in its name"                                                                                                                                                                            |
| `href` hardcoded, ignoring `event.href`                                                                  | Fails the same test's `href` assertion                                                                                                                                                                                                                   |
| `width` computed as `100 - left`, reusing the left percentage instead of independent arithmetic          | Fails only "computes left and width independently for an interior column"; both original width tests remain unaffected                                                                                                                                   |
| Both `left` and `width` hardcoded from a `column === 0` ternary, `columnCount` never read                | Fails only the same test; both original width tests remain unaffected here too                                                                                                                                                                           |
| `KIND_BADGE_VARIANT` shuffled (`lecture`↔`exam`)                                                         | Fails exactly the two shuffled kinds' own colour-pair tests                                                                                                                                                                                              |
| Time badge painted `variant="default"` instead of `"dark"`                                               | Fails only "paints the time on the dark pill"                                                                                                                                                                                                            |
| Visible title node removed, `aria-label` left untouched                                                  | Fails only "shows the title and course code as visible text, not only inside the link name"; every `toHaveAccessibleName` assertion remains unaffected, confirming that test alone cannot catch a title painted nowhere but the attribute                |
| `lab` kind badge painted a raw `bg-olive` span instead of `Badge`'s `green` variant                      | Both "never paints a kind badge with --olive behind white" and "paints the lab badge in its audited pair" fail independently, confirming the two are real, non-overlapping coverage rather than one assertion doing the other's job                      |
| `NowLine`: `top` hardcoded to `0`                                                                        | Fails only "sits where it is told"                                                                                                                                                                                                                       |
| `NowLine`: `timeLabel` not rendered, static placeholder shown instead                                    | Fails only "announces the current time"                                                                                                                                                                                                                  |
| `NowLine`: every `bg-destructive`/`border-destructive` replaced with `bg-accent-red`/`border-accent-red` | Fails only "never paints the time label on --accent-red"                                                                                                                                                                                                 |
| `NowLine`: `aria-hidden="true"` added to the root                                                        | Fails only "exposes the time to the accessibility tree"; "announces the current time" remains unaffected, since `getByText` does not filter on `aria-hidden` — confirming that test alone cannot catch the marker being hidden from assistive technology |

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

A day column here can be under 200px wide, well short of the roughly 800px-plus lane `PlannerDayGrid` gives every event, and `PlannerEventCard`'s own badge row (`event-card.tsx`) is not built against a column that narrow: its two badges sit in a plain `flex items-center gap-2` row with no `flex-wrap` and no `min-w-0`. Without `overflow-hidden` on the card itself, squeezed into half of a roughly 150px week column, the second badge's own pill can lay out wider than the space left for it; with nothing on the card to clip that overflow, the pill paints past the card's own right edge and, since a `columnCount: 2` card's right edge already sits flush against its day column's own right edge, past the column too — a visible fragment of the neighbouring day's own colour bleeding into its box. `overflow-hidden` on the card's class list fixes it directly: rendered in a real browser at week-grid column widths with a two-column event on one day, a tight screenshot crop straddling the card's own measured edge shows the cut landing exactly at the card's edge, nothing beyond it, where without the class the badge's blue pill and white "L" of "Lecture" cut off mid-glyph with nothing past that line. `PlannerEventCard`'s own bounding rect was never the question — it stops at its column edge in both the wide day-grid lane and the narrow week-grid one regardless, because it is always sized by its own percentage `left`/`width`. What escapes without the class is a _descendant's_ laid-out box, which a parent's own rect says nothing about: `getBoundingClientRect()` on the badge itself reports its true, unclipped position regardless of whether `overflow-hidden` is present — measuring the card's box alone is not sufficient proof of what the reader actually sees painted on screen; confirming actual containment needs a pixel-level screenshot at the card's own edge, not a rect comparison. `event-card.test.tsx` covers the mechanism (`overflow-hidden` present on the rendered card) rather than a real layout measurement, since `jsdom` computes no layout at all — every element's `getBoundingClientRect()` there is degenerate — so the browser-level check above is what the class-presence assertion stands in for.

The diagonal hatch is `PlannerDayGrid`-only, painted from `--planner-stripe` as an inline `style.backgroundImage` — `repeating-linear-gradient(135deg, var(--planner-stripe) 0, var(--planner-stripe) 1px, transparent 1px, transparent 11px)`, `.day-events`'s own rule with the literal swapped for the token — never as a Tailwind `bg-[...]` class. `cn()` is `twMerge(clsx(...))`, and `background` is a shorthand: a class built from it resets `background-color` to its initial value even when `twMerge` keeps both classes rather than dropping one. `data-day-events` paints no `background-color` of its own for exactly that reason, so the `Card` underneath supplies it and the hatch sits on top, not in place of it: `getComputedStyle` on `[data-day-events]` reports `background-color: rgba(0, 0, 0, 0)` and the resolved gradient as `background-image`, while the ancestor `[data-slot="card"]` keeps its full class list (`rounded-lg bg-card p-5 text-card-foreground shadow-card-lg`) and its own opaque `background-color` intact underneath.

**Why it is this way:** Nothing else in this codebase paints `--planner-stripe`. Rendered at full size in both themes and cropped at 2x zoom over a clean stretch of grid, the hatch is visible in both — faint diagonal lines roughly 11px apart, more visible in the dark theme than the light one, which matches the token's own measured range: the composited stripe measures 1.0602:1 against `--background`/`--card` and 1.0481:1 against `--muted` in the light theme, and 1.1493:1 / 1.1759:1 / 1.1887:1 against `--background`/`--card`/`--muted` in the dark theme — within a hundredth of the claimed 1.05–1.19:1 range at every point (`--muted` in light lands at 1.0481, just under the range's own stated floor), consistent with a mark meant to reinforce the grid rather than carry information on its own, per `theme.css`'s own comment on the token and the 1.4.11 reasoning above it. `--accent-blue-strong`, the hour gutter's colour in both grids, measures the same way: 7.85:1 against `--background`/`--card` and 7.37:1 against `--muted` in light, 6.81:1 / 6.28:1 / 5.88:1 in dark — all far clear of AA, unlike the design's own `--accent-blue` (`#3E7BFA`), which measures 3.88:1 against white and fails the 4.5:1 text floor `.hour`/`WeekView`'s inline label both paint it against.

Every assertion in `day-grid.test.tsx`, `week-grid.test.tsx`, and the one added to `event-card.test.tsx` for the overflow fix is independently load-bearing against the mutations below.

| Mutation                                                                                                                                                                            | Result                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Day grid: `dayHeading` swapped for `weekHeading` in the destructure                                                                                                                 | Fails only "heads the grid with the day being viewed"                                                                                                                                             |
| Day grid: `hours.map` narrowed to `hours.slice(0, 1).map`                                                                                                                           | Fails only "labels every hour it was given"                                                                                                                                                       |
| Day grid: `height: gridHeightPx` replaced with `minHeight: gridHeightPx`                                                                                                            | Fails only "is as tall as the grid it was given, not as tall as its contents"                                                                                                                     |
| Day grid: now-line rendered unconditionally, with fallback values when `nowLine` is null                                                                                            | Fails only "draws no now-line on a day that is not today"                                                                                                                                         |
| Day grid: empty-state condition inverted (`dayEvents.length === 0` → `dayEvents.length > 0`, branches unchanged)                                                                    | The grid/message branches swap, so every test that expects the grid on a non-empty day, plus the empty-day message test itself, fails                                                             |
| Week grid: `weekHeading` swapped for `dayHeading` in the destructure                                                                                                                | Fails only "heads the grid with the week being viewed"                                                                                                                                            |
| Week grid: every header's label and date hardcoded to `weekDays[0]` (the same day five times), keyed correctly by `dateIso`                                                         | Fails only the pairing test; Tuesday's own header (`data-week-day-header="2026-05-19"`) reads "Mon"/"18"                                                                                          |
| Week grid: each header's `dayLabel` read from `weekDays[(i + 1) % 5]` while its `dayOfMonth` stays correct                                                                          | Fails only the same test; Monday's own header (`dateIso: '2026-05-18'`) reads "Tue" paired with "18"                                                                                              |
| Week grid: every day's events box rendered `weekDays[0].events` regardless of which day                                                                                             | Fails only "places each day's events in that day's own column, not every column"                                                                                                                  |
| Week grid: the now-line's `day.dateIso === view.dateIso` guard dropped, rendered in every day column                                                                                | Fails only "draws the now-line only in the column for the day being viewed"                                                                                                                       |
| Week grid: `isEmpty` computed with `weekDays.some(...)` instead of `weekDays.every(...)`                                                                                            | The default fixture (some but not all days empty) shows the empty-week message instead of the grid, failing every test that reads inside a day column                                             |
| Week grid: `weekDays` reversed (`[...weekDays].reverse()`) before both the header and event-column maps                                                                             | Fails only "renders the five day columns left to right…"; every keyed lookup (pairing, placement, now-line) finds its column wherever it moved to and remains unaffected                          |
| Week grid: each header's `dayLabel`/`dayOfMonth` reconstructed from array position (`['Mon', 'Tue', 'Wed', 'Thu', 'Fri'][i]`, `27 + i`), `day.dayLabel`/`day.dayOfMonth` never read | The pairing test (Friday's `dayOfMonth` reads `31`, not `1`) and the adversarial position test (every label/date wrong) both fail; the order test and every event/now-line test remain unaffected |
| Week grid: `day.events.map` narrowed to `day.events.slice(0, 1).map`                                                                                                                | Fails only the placement test; Wednesday's second event ("Case Studies") goes missing, its first ("Foundations") still renders                                                                    |
| `PlannerEventCard`: `overflow-hidden` removed from the card's class list                                                                                                            | Fails only "clips its own content at its own edge…"                                                                                                                                               |

This is the set of mutations each assertion above catches; it is not a claim that no other wrong implementation could pass these tests.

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

Reusing `Calendar`'s own `modifiersClassNames` prop rather than adding a new `data-<modifier>` consumer is what keeps `relative` (needed for the dot's `absolute` positioning) off every day cell that carries no event: `react-day-picker`'s `getClassNamesForModifiers` always keeps a cell's base `classNames[UI.Day]` as the first class in its list and only _pushes_ an active modifier's own class alongside it, never replacing the base — this is what `getClassNamesForModifiers.js`'s own source shows, the same source `Calendar`'s own `CalendarDay` reads to produce the `data-has-event` attribute this file relies on. A day without an event never gains `position: relative` it doesn't need, and this file never has to restate `Calendar`'s own `'text-xs rounded-xs'` to avoid silently dropping it — a real risk with `classNames`, which replaces per-key rather than merging, and is exactly why this file touches only `[UI.CaptionLabel]` there (the month/year caption's own 13px/700-weight/`--ink` styling, `.mini-cal .h`) and leaves `[UI.Day]` alone.

`MiniCalendar` carries `'use client'` — the one genuinely load-bearing finding in this pair, and one no test in this repository's own suite could catch. `labels.labelGridcell` is a function value passed as a prop; a Server Component cannot hand a function down to a Client Component (`Calendar` already carries its own `'use client'`) because there is nothing meaningful to serialise across that boundary. `PlannerPage` renders `MiniCalendar` with no `'use client'` of its own, so without one here, Next.js fails the request at render time with the exact error "Functions cannot be passed directly to Client Components... {labelGridcell: function labelWithEvent}" — reproducible against a real `next dev` server with a headless Chromium hitting `/planner`, and gone once `'use client'` is added. `vitest`'s `jsdom` environment renders straight to React with no server/client split at all, so all six of `mini-calendar.test.tsx`'s own assertions pass on both sides of the fix — a component-level test suite cannot prove a route survives an actual server render, which is exactly the gap rendering `/planner` through a real `next dev` server closes, and skipping that step would ship a route that 500s on every request.

The planner page itself is a thin composition: it awaits `searchParams`, calls `getPlanner`, computes `activeKind` via `normalizePlannerKind`, and renders a Day/Week toggle (two links, `aria-current="page"` on the active one, `plannerHref` for both hrefs), `PlannerFilters`, and a `1fr 280px` grid holding the day or week grid beside `MiniCalendar`. The design's own right-rail card beneath the calendar — "Placeholder widget for event details information" in the source — is not reproduced; see the deviation below.

**Why it is this way:** A page with no client state means every piece of "current selection" — the active filter, the active view, the highlighted calendar day — has to be reconstructed from the URL on every request, which is what makes `plannerHref` load-bearing rather than a convenience: two independent places building the same query string by hand is how one of them silently drops a parameter, and dropping `date` or `view` from a chip's own href is not a cosmetic bug — it teleports a reader who touched a filter back to today, or back to the day view, without their asking for either. The table below reproduces that exact failure mode.

Reusing `Calendar`'s own `today` prop for "the day being viewed," rather than adding a second, `MiniCalendar`-specific "selected day" concept, follows the same discipline `PlannerDayGrid`/`PlannerWeekGrid` already established for reusing existing geometry instead of inventing parallel machinery: `Calendar` already ships one audited, tested highlight mechanism (`bg-pill-blue`/`text-pill-blue-foreground`, audited for AA in `calendar.test.tsx`), and the design's own CSS never distinguished a "selected" day from "today" in the first place, so there is no second visual language this component would even be reproducing.

**Deviation from the source design — the leading "Filters" chip and the trailing "Assignments" chip are both omitted:** the design's own `filters-row` renders six controls; only the four that filter to a real `CalendarEventKind` are reproduced. "Filters" opens a menu nothing in this codebase builds — the same reasoning that already dropped the dashboard's own non-functional "Filters" button (`dashboard/page.tsx`'s own comment). "Assignments" is not merely unbuilt, it is inert in the mock itself (`<button className="filter-chip">Assignments</button>`, no `role`, no `aria-selected`, no `onClick` — every other chip in the same row has all three), and `getPlanner`'s own `FILTERABLE` list has no `'assignment-due'` entry for it to filter by regardless.

**Deviation from the source design — the active filter chip paints `--primary`, not `--olive`:** `.filter-chip.active` in the design paints `background: var(--olive)` under white 12px semibold text. `--olive` (`#51B688`) measures 2.50:1 against white — `theme.css`'s own comment on `--primary` records this figure directly — under WCAG AA's 4.5:1 floor for normal-size text, which this label is. `bg-primary text-primary-foreground` replaces it, the same audited pair `Badge`'s `green` variant and `NotificationRow`'s "grade" circle already use for the identical reason.

**Deviation from the source design — the active Day/Week segment paints `--primary`, not `--olive-2`:** `.segmented button.active` paints `background: var(--olive-2)` (`#6C9D66`) under white 12px semibold text, a different token from the filter chips' own `--olive` but the same failure: using the identical sRGB relative-luminance arithmetic `theme.contrast.test.ts` runs (linearize each channel, weight `0.2126/0.7152/0.0722`, `(lighter + 0.05) / (darker + 0.05)`), `--olive-2` against white measures 3.1568:1 — under the same 4.5:1 floor, and the same formula gives `2.5010:1` for `--olive` against white, matching `theme.css`'s documented figure exactly. `bg-primary text-primary-foreground` replaces it here too, for the same reason and the same pair.

**Deviation from the source design — no month-navigation controls on the mini calendar:** the design's own `.mini-cal .h` carries previous/next month buttons (`MiniCalendar`'s own `useState` in `screens-more.jsx`, changing which month renders). This screen has no client state for either button to update — the same reason the filter chips are links rather than buttons, and the same reason the dashboard's own "Filters" button stays wired to nothing rather than removed. A button that changes nothing on click is worse than one that is not there at all, so `hideNavigation` is passed to `Calendar` instead of rendering two inert chevrons.

**Deviation from the source design — the right-rail event-details card is not reproduced:** the design's own card beneath the mini calendar reads, verbatim, "Placeholder widget for event details information" — the source names it a placeholder itself. Nothing in `PlannerView` describes a single "focused" event for such a card to describe, so there is no real data behind it to build.

Every assertion in `planner-filters.test.tsx`, `mini-calendar.test.tsx`, the page's own `planner.test.tsx`, and the three `normalizePlannerKind` cases added to `planner.test.ts` is independently load-bearing against the mutations below.

| Mutation                                                                                                  | Result                                                                                                                                                                                                                                                                                        |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PlannerFilters`: `FILTERS` array reversed (Exams…All)                                                    | Fails the four-filters order test and the four-chip href test, the only two that read render order rather than looking a chip up by name                                                                                                                                                      |
| `PlannerFilters`: `isActive` hardcoded `true`                                                             | Fails the active/inactive test plus all four `it.each` "marks only the %s chip active" cases                                                                                                                                                                                                  |
| `PlannerFilters`: chip href's `date` replaced with a literal                                              | Fails "keeps the day and the view when the filter changes" (the Labs href) and the four-chip href test                                                                                                                                                                                        |
| `PlannerFilters`: chip href's `view` hardcoded to `'day'`                                                 | Fails the same two tests, from the other parameter                                                                                                                                                                                                                                            |
| `PlannerFilters`: the design's own "Filters" chip reproduced                                              | Fails only "omits the design's Filters chip"                                                                                                                                                                                                                                                  |
| `PlannerFilters`: every chip's href `kind` reads `activeKind` instead of its own `filter.kind`            | Fails "keeps the day and the view when the filter changes" (activeKind `'all'` leaks into the Labs chip's own href) and the four-chip href test                                                                                                                                               |
| `PlannerFilters`: `aria-current` value changed from `'true'` to `'page'`                                  | Fails "marks the active filter for assistive technology, not only in colour" plus all four `it.each` cases, which all read the literal `'true'` string                                                                                                                                        |
| `PlannerFilters`: active chip's fill swapped `bg-primary` → `bg-olive`                                    | No assertion otherwise reads the chip's own class list; "paints the active chip with the audited `--primary` fill" closes the gap and fails only against this mutation                                                                                                                        |
| `MiniCalendar`: `month` hardcoded to January 2026                                                         | Fails five of the six assertions                                                                                                                                                                                                                                                              |
| `MiniCalendar`: `hasEvent` hardcoded to `[]`                                                              | Fails three of the six assertions                                                                                                                                                                                                                                                             |
| `MiniCalendar`: `labelWithEvent` always appends the event text                                            | Fails only "says nothing extra about a day with no event"                                                                                                                                                                                                                                     |
| `MiniCalendar`: `labelWithEvent` never appends it                                                         | Fails only "gives an event day text..."                                                                                                                                                                                                                                                       |
| `MiniCalendar`: `after:bg-olive` dropped from the dot's class string                                      | Fails only "paints the dot itself..."                                                                                                                                                                                                                                                         |
| `MiniCalendar`: `today={viewedDate}` removed                                                              | Nothing else checks the viewed day's own highlight; "marks the day being viewed with the same audited pair" closes the gap and fails only against this mutation                                                                                                                               |
| `MiniCalendar`: `dateFromIso`'s `month - 1` changed to `month`                                            | Fails two of the six assertions                                                                                                                                                                                                                                                               |
| `MiniCalendar`: `modifiers={{ hasEvent }}` changed to `modifiers={{ hasEvent: true }}` (every day dotted) | Both negative assertions in "…and no other day"/"paints the dot itself" catch day 15 wrongly gaining the marker; "says nothing extra about a day with no event" fails the same way                                                                                                            |
| `page.tsx`: toggle links' href hardcoded (fixed date, `kind: 'all'`)                                      | Fails only "carries the viewed date and the active filter on the toggle links"                                                                                                                                                                                                                |
| `page.tsx`: toggle `isActive` computed as `toggle.view === 'day'`                                         | The default-view test alone cannot tell "reads `view.view`" from "always marks Day active, since that's the default"; "moves the toggle's own aria-current when the view actually switches" (`?view=week`) closes the gap and fails only against this mutation                                |
| `page.tsx`: day/week grid branch condition inverted (`view.view === 'week' ? Day : Week`)                 | Fails four of the eight assertions                                                                                                                                                                                                                                                            |
| `page.tsx`: `activeKind` hardcoded to `'all'`                                                             | Fails three of the eight assertions                                                                                                                                                                                                                                                           |
| `page.tsx`: `MiniCalendar`'s `eventDates` hardcoded to `[]`                                               | No test otherwise checks the mini calendar's own dots at the page level, only `MiniCalendar`'s own unit tests, which can't see a page wiring the wrong prop; "dots the mini calendar with getPlanner's own eventDates, not an empty prop" closes the gap and fails only against this mutation |
| `planner.ts`: `normalizePlannerKind` weakened to `kind ?? 'all'` (drops the `FILTERABLE` check)           | Fails the new "falls back to all for an unrecognised kind" case and `getPlanner`'s own pre-existing "falls back to every kind when the filter is not one it knows"                                                                                                                            |

Three of the mutations above — the active chip's fill, the mini calendar's "viewed day" highlight, and the page's `eventDates` wiring — are each caught by an assertion built for exactly that fact: `planner-filters.test.tsx` checks the active chip's own class list directly; `mini-calendar.test.tsx` checks the viewed day's own `bg-pill-blue`/`text-pill-blue-foreground` classes; `planner.test.tsx` checks the mini calendar's own `data-has-event` markers as the page itself renders them. This is the set of mutations that either fail loudly or are caught by an assertion built for exactly that gap — not a claim that no other wrong implementation could pass this suite.

**Wiki page this feeds:** Design-System.md

## Browser-only checks: axe scans and the geometry no unit test can see

**Audience:** Contributors touching the planner, gradebook, or notifications screens, or anyone adding an `e2e/` spec for a fourth one.

**Public surface:** `e2e/planner.spec.ts` and `e2e/notifications.spec.ts` (new); `e2e/grades.spec.ts` and `e2e/geometry.spec.ts` (extended). `ItemVerdict` in `src/components/olive/grades/grade-week.tsx` and `GradesPage` in `src/app/(learn)/grades/page.tsx` each carry a small fix required to pass these axe scans.

**What a reader must understand:** The unit suite (`pnpm vitest run`) covers the planner, gradebook, and notifications screens along with everything else in this codebase, and every one of those tests runs under `jsdom`, which resolves no CSS at all and models no server/client boundary. Three real defects are invisible to that suite for exactly that reason: a two-up planner event's badge row painting past its own week-grid column (jsdom lays nothing out — there is no layout for a badge to escape); `MiniCalendar` handing a function prop across a server/client boundary jsdom does not model; and two genuine accessibility violations no component test asserts against at all. Each is checked here instead.

`planner.spec.ts` scans `/planner` three ways — the default day view, `?view=week`, and `?kind=lab` as a filtered view — each in light and dark, six scans total. `grades.spec.ts` gains the same pattern for two courses: `/grades` (Donna's default, PSY101, marked and non-empty) and `/grades?course=crs_phy101` (no grade categories at all for her — `gradebook.test.ts`'s own "shows an em-dash for a course with nothing graded" pins the identical fact at the data layer). `notifications.spec.ts` scans `/notifications` once, in both themes — Donna's inbox is never empty, so there is only ever the populated list to scan. All three files copy `shell.spec.ts`'s own `freezeAnimation` helper verbatim rather than importing it, the same duplication `journey.spec.ts`'s own comment on the same helper already explains: a spec file that exports turns into a module Playwright still collects as a test file, and four duplicated lines cost less than a shared-helper module none of these files otherwise needs.

Two real violations trace to the week accordion's own markup, both on `/grades` with a course that has marks, neither on the empty one — proof in itself that both trace to markup an empty course never renders. `aria-prohibited-attr`: `ItemVerdict`'s own chip carries `aria-label="Passed"`/`"Not passed"` on a bare `<span>`, whose implicit ARIA role (`generic`) the ARIA spec excludes from name calculation entirely, silently discarding the label rather than merely leaving it undecorated — `role="img"` fixes it: the smallest role that both accepts a label and fits what the chip is, a small painted icon standing in for a word. `heading-order`: `AccordionHeader` (`src/components/ui/accordion.tsx`, inside `GradeWeek`) wraps every week's trigger in an actual `<h3>`, unconditionally — Radix's own implementation, not a prop either component can turn off — with nothing otherwise sitting between that h3 and `GradesPage`'s own single `<h1>`. `GradesPage` carries a `<h2 className="sr-only">Weekly grades</h2>`, real heading text a sighted reader never needs since the page already says as much out loud, landing between the two levels for the same reason `CoursesPage`'s own `<h2 className="sr-only">Enrolled courses</h2>` does for the identical problem in its own accordion.

`geometry.spec.ts` gains six tests, five pinning a single literal pixel value apiece — the day grid's `HOUR_PX`/`DAY_WINDOW.hourPx` (80, measured as the vertical gap between two adjacent hour labels rather than read off any one element's own style, since the value is a spacing, not a size), the planner event card's own radius (16, `.event`'s `var(--r-lg)`), the gradebook chain node's diameter (32, `.progress-chain .node`), the score ring's diameter (76, `.score-ring`, checked on both of the gradebook's own rings independently so neither can stand in for the other), and the notification row's kind circle (36, `.notif .ic-circle`). None of the five had ever shipped wrong; each guards against the day a fixed pixel size stops being immune to the same failure mode the file's first eleven values already suffered, on an axis jsdom is exactly as blind to whether the number is right or wrong.

The sixth is the one this pair of files makes provable at all: that a two-up planner event's badge row paints nothing past its own week-grid day column. `overflow-hidden` on `PlannerEventCard` is already the fix, owned by the day and week grid components themselves — the prior entry on the day and week grids describes the bug and notes that `event-card.test.tsx`'s own "clips its own content" test can only see the class's presence, because jsdom lays nothing out to be clipped in the first place. This test turns that browser-level check into an assertion. It is deliberately not a `getBoundingClientRect()` comparison between the badge and the day column: `overflow-hidden` on an ancestor never moves a descendant's own laid-out position, only what gets painted, so the badge's rect reports the same unclipped extent whether or not the class is doing its job — the mutation table below demonstrates this directly. The test instead asserts two things: first, that the badge's own unclipped right edge really does fall more than 10px past the column's — proof the row has somewhere to escape to, so the second assertion cannot pass vacuously — then hit-tests a point in that gap with `document.elementFromPoint`, the same technique `journey.spec.ts`'s own "leaves the end of the page reachable at 375" test already uses to tell "present in the DOM" apart from "actually painted there."

**Why it is this way:** Every new assertion here is independently load-bearing against a targeted mutation — none of these checks live in a place the unit suite could see them change.

| Mutation                                                                    | Result                                                                                                                                                                                 |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DAY_WINDOW.hourPx` (`planner.ts`) changed from `80` to `90`                | Fails only "the day grid's hour spacing is 80px", reading `90` where `80` is expected                                                                                                  |
| `PlannerEventCard`'s radius class changed from `rounded-md` to `rounded-lg` | Fails only "an event card is rounded to 16px"                                                                                                                                          |
| `ChainNodeDot`'s size class changed from `size-8` to `size-9`               | Fails only "a chain node is 32px across"                                                                                                                                               |
| `ScoreRing`'s size class changed from `size-[76px]` to `size-[80px]`        | Fails only "a score ring is 76px across", reading `80` where `76` is expected, on the "Course status" ring first                                                                       |
| `NotificationRow`'s kind-circle class changed from `size-9` to `size-10`    | Fails only "a notification's kind circle is 36px across"                                                                                                                               |
| `overflow-hidden` removed from `PlannerEventCard`'s class list              | Fails only "an event in a week-grid column paints nothing outside that column", reading `true` where `false` is expected — the exact regression this test exists to catch              |
| Notification body text painted `#f5f5f5` on white                           | Fails in the light theme with a real `color-contrast` violation (1.09:1 against the 4.5:1 required), proving the scan's own wiring catches a violation rather than merely finding none |
| Planner event title painted `#f5f5f5` on white                              | Fails the day view in the light theme with the identical `color-contrast` violation, the same proof for the second new spec file                                                       |

`grades.spec.ts`'s own proof is the two violations above, found rather than introduced: both the `aria-prohibited-attr` and `heading-order` failures are present against the unpatched code, and the scan's `results.violations` reads `[]` once each fix lands — no mutation needed where a real regression already supplies one.

**Wiki page this feeds:** Design-System.md
