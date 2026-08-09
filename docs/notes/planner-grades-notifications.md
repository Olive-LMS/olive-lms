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

Each item's `percent` is derived from `grade.points / item.pointsPossible`,
never read off a stored field — there is no stored percentage on `GradeItem`
or `Grade` to begin with, so the field is derived or it doesn't exist. An item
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
`points: grade ? grade.points : null` to `: 0` fails both
"leaves an ungraded item pending rather than scoring it zero" and "leaves a
week of only ungraded items pending too" — the pending path is not exercised
by the passing tests unless zero and null actually diverge.

Sorting the grouped weeks by number rather than relying on `Map` insertion
order is also load-bearing, not defensive habit: PSY101's own item list is
not already week-ordered (`assignment_1`, `assignment_2`, `quiz_1`,
`participation_1`, `final_1` land in weeks 3, 5, 4, 6, 11 — quizzes and
assignments interleave), so even the un-reversed fixture only comes back
`[3, 4, 5, 6, 11]` because of the explicit sort. Confirmed by mutation:
replacing `.sort(([a], [b]) => a - b)` with the argument-less `.sort()` fails
both "numbers weeks from the term start" and "orders weeks by number,
whatever order the items arrive in" — `.sort()` compares weeks as strings,
so week 11 sorts before week 3.

Mutation testing surfaced three gaps that all trace back to the same shape:
every PSY101 week in the fixtures holds exactly one graded item, so nothing
built only from the fixtures could tell a recomputed-from-aggregate answer
apart from a per-item shortcut that happens to agree whenever a week has
one item — no PSY101 week has more than one. All three are pinned now by
tests built by hand rather than added to the fixtures: `groupItemsIntoWeeks`
takes plain arrays, and a multi-item PSY101 week added to `assessment.ts`
would change what every other gradebook test sees for the sake of one
assertion here.

The first is the week's `percent`: a points-weighted ratio and a plain mean
of item percentages agree on any single-item week. "Sums points across a
week's items rather than averaging their percentages" gives a 10-point item
scored 9 and a 100-point item scored 20 in the same week — 29/110 ≈ 26.36%
points-based against 55% as a mean of the two item percentages, far enough
apart that no rounding question arises. Confirmed by mutation: replacing the
points-ratio percent with `graded.reduce((sum, i) => sum + i.percent!, 0) /
graded.length` leaves 14 of the file's 15 tests green and fails only this
one, `29/110 to be close to 55`; restoring the ratio returns the suite to
15/15. A wrong denominator (item count instead of points possible) was
already being caught before this test existed, and still is, only more
broadly now: it fails three tests instead of two — "scores a week from the
points of its graded items" and "fails a week that falls under the scheme's
passing floor" as before, plus the new "sums points…" test itself, since
dividing 29 earned points by an item count of 2 (`1450`) is just as wrong an
answer as dividing them by 1 was for the single-item weeks. So the suite was
never blind to every aggregation bug, only to the specific
mean-of-percentages alternative.

The second and third both concern `isPassing` rather than `percent`. The
second needed a week where two items *disagree* about passing, which no
single-item week and no fixture week can produce: "passes a week from its
aggregate percent even when one of its items does not pass on its own" gives
a 100-point item scored 100 and a 100-point item scored 55 against this
scheme's 60 floor. The aggregate is 155/200 = 77.5%, which passes; the
55-point item does not pass on its own. Confirmed by mutation: computing the
week's `isPassing` as `weekItems.every((i) => i.isPassing !== false)`
instead of recomputing it from the week's own percent leaves 14 of 15 tests
green and fails only this one (`expected false to be true`) — every other
week the suite checks has items that agree, where an AND-of-items and a
recomputed-from-aggregate answer coincide. The same test's second assertion,
on the 55-point item's own `isPassing`, is not itself the third gap but
confirms in passing that a failing item's flag is independently correct.

The third gap is that no test had ever asserted `isPassing` on a graded,
*passing* item — "scores a week from the points of its graded items" now
does, on `week3`'s single item, alongside a comment explaining why a
hardcoded `true` wouldn't be enough to satisfy that assertion on its own.
Confirmed by mutation: hardcoding an item's `isPassing` to `true`
unconditionally fails two tests, neither of which is the new assertion
itself (`true` is what a correct implementation gives there too) — the
pre-existing "leaves an ungraded item pending rather than scoring it zero"
(`expected true to be null`) and the 55-point item's own `isPassing` in the
aggregate-vs-AND test above (`expected true to be false`).

Item-level `percent` and `rangeLabel` were checked and are not at risk from
the same one-item-per-week shape: both are computed inside the per-item
loop, before items are grouped into weeks at all, so neither can depend on
how many other items share a week — a week's own `percent` and `isPassing`
are recomputed from raw points, never read off an item's `percent` field.
Confirmed by mutation: dropping the item percent formula's `* 100` fails the
item-level percent test directly (`0.95` instead of `95`), and now fails a
second test too — "scores a week from the points of its graded items" — but
not on the week's own `percent` or `isPassing`, which both stay correct at
`95` and `true`; it fails on that test's item-level `isPassing` assertion
specifically, because `0.95` no longer crosses the scheme's `60` floor. That
second failure is a consequence of pinning item-level `isPassing` in the same
test, not evidence that the week aggregate leaked the bug.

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
of the result, and "no overlap" has to be decided against the *unclamped*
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
and `Math.min` for *every* event's clamp regardless of how well-formed that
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
