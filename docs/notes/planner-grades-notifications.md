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
