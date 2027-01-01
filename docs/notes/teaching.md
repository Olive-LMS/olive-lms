# Teaching — engineering notes

## Actions on a course

**Audience:** Contributors adding something an educator or administrator can
change.

**Public surface:** `taughtCourses` and `taughtCourse` from
`src/server/queries/taught-courses.ts`; `requireTaughtCourse` and `chosenCourse`
from `src/server/teaching/access.ts`; `field`, `requiredText`, `refuse`, `saved`
and `answer` from `src/server/form.ts`; the operations under
`src/server/operations/`; the actions in
`src/server/teaching/*-actions.ts` and `src/server/admin/term-actions.ts`.

**What a reader must understand:** Units, lessons, material, the roster, grade
categories and items, marks and assignment settings are changed by operations,
which start with `taughtCourse(actor, input.courseId)`. Terms are too, and those
operations check that the actor is an administrator. The actions in front of them
only connect a form, as `docs/notes/operations.md` describes.
An action that holds its own rules starts with
`requireTaughtCourse(form.get('courseId'))`, or `requireRole(…)` when there is
no course yet, answers a mistake with `refuse(…)`, in words the person can act
on, and success with `saved(…)`, which also refreshes the pages that show what
changed. Either way, every other id is still something a stranger typed: look
each one up together with `course.id`.

**Gotchas:** An empty number box arrives as `''`, and `Number('')` is 0. Parse
with a pattern, so a blank mark is not a zero. A date input
sends a day, which `endOf` or `startOf` from `src/lib/zoned-time.ts` turns into an
instant in the institution's zone: work due on a day is due at 23:59 there. When
the form was showing a stored instant, use `movedTo`, which leaves it alone if the
day is the same.

**Why it is this way:** Actions take form fields because that is what a form
sends, and one shape lets `ActionForm` and `ActionButton` run any of them.
Unknown courses and other people's courses answer alike, so an id cannot be
tested for existence.

**Wiki page this feeds:** Architecture-Overview.md

## Drafts

**Audience:** Contributors writing a query a learner's screen uses.

**Public surface:** `courses.published_at`; `isOpen`, `enrolledCourses` and
`isEnrolled` from `src/server/queries/enrollment.ts`.

**What a reader must understand:** An enrollment alone does not open a course.
A query that starts from `enrolledCourses` or `isEnrolled` is already right;
one that joins `enrollments` itself has to join `courses` and add `isOpen`.

**Why it is this way:** The column records when the course opened, which is a
fact, and "is a draft" is the absence of it. Instructors see their own drafts on
the learner screens because that is the preview: the same page a student will
get, not an imitation of it.

**Wiki page this feeds:** Architecture-Overview.md

## Editing the outline

**Audience:** Contributors changing how units and lessons are arranged.

**Public surface:** the operations in `src/server/operations/units.ts` and
`src/server/operations/lessons.ts`; `editOutline` and the rest of what they share
with material in `src/server/operations/outline.ts`; the actions in
`src/server/teaching/content-actions.ts`; `parseLength` from `src/lib/length.ts`.

**What a reader must understand:** `editOutline` holds the course's row for the
length of the edit. Units and lessons are renumbered 1, 2, 3… after a move or a
delete, because those numbers are the ones on screen. A unit another one opens
after cannot be deleted until that rule changes.

**Why it is this way:** Two edits that are each fine can be wrong together: two
units given the same place, or two release rules that close a loop. Holding one
row makes them take turns. Loops are refused here rather than tolerated when
read, because `deriveUnitStates` has no sensible answer to give for one.

**Wiki page this feeds:** Architecture-Overview.md

## The mark sheet

**Audience:** Contributors changing how marks are entered.

**Public surface:** the `saveMarks` operation and its `MarkChange` in
`src/server/operations/marks.ts`, and the action of the same name in
`src/server/teaching/grading-actions.ts`;
`getMarkbook` from `src/server/queries/teaching.ts`; `MarkSheet` from
`src/components/olive/teaching/mark-sheet.tsx`.

**What a reader must understand:** Each student's row sends `mark:<id>` and
`feedback:<id>` with the values the page was opened with beside them, as
`was:<id>` and `wasFeedback:<id>`. The action turns them into one entry for each
student, and the operation skips those that match. One that differs is written
only if the database still holds what the page was showing. One bad row saves
nobody's marks, so what is on screen is never half saved.

`writeMark` is the one function that gives, changes or takes away a mark, in the
transaction that holds the item. `saveMarks` answers with a `MarkChange` for each
student whose mark it wrote: the row before and the row after, where `null` is no
mark.

**Gotchas:** Marks are compared as numbers, so typing `7.0` over a `7` changes
nothing.

**Why it is this way:** Two people marking the same class is ordinary, and the
usual result of a plain save is that the second one silently restores every mark
the first one changed. Comparing against what was shown catches that without
locking anyone out while the page is open. Course grades are worked out by the
same `computeCourseGrade` the student's gradebook uses, so the two agree.

An item that students hand work in for shows the state of each student's work
beside their mark. `docs/notes/assignments.md` covers it.

**Wiki page this feeds:** Architecture-Overview.md

## Forms that save

**Audience:** Contributors building a screen with something to fill in.

**Public surface:** `ActionForm`, `ActionButton` and `Disclosure`, and the
fields in `field.tsx`, all in `src/components/olive/form/`; `FormState` and
`FormAction` from `src/lib/form-state.ts`.

**What a reader must understand:** `ActionForm` submits to an action and shows
its answer: an error beside the button, a success as a toast. `adds` marks a
form that creates something, which empties itself afterwards, keeping anything
typed while it was saving; any other form folds away the `Disclosure` it is in.
`ActionButton` is for an action with nothing to type, and `confirm` asks first.

**Gotchas:** React empties a form whose `action` it ran, even when the action
refused. `ActionForm` submits by hand so a refusal costs nobody their typing. A
save can replace the form that made it: the mark sheet is rebuilt from the new
marks. The toast is raised as the answer arrives, not in an effect of the form,
which would be gone by then. A field made of more than one control, like
`RichTextField` or `FileField`, listens for its form's `submit` and `reset`
events and drops only what was sent.

**Why it is this way:** `Disclosure` is the browser's own `<details>`, which
brings its keyboard behaviour and its announced state with it, so a page with
forty foldable forms needs no script to open one.

**Wiki page this feeds:** Architecture-Overview.md
