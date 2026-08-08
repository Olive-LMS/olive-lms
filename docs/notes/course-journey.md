# Course journey — engineering notes

Written as each area lands; consolidated into the wiki once the course journey is complete.

## Fixtures: storing facts, not derived values

**Audience:** Contributors writing fixture data for tests or future database seeds.

**Public surface:** Fixture modules in `src/fixtures/` exporting row types and reference data, consumed by tests and derivation queries. `REFERENCE_NOW` from `src/fixtures/now` pins the instant every fixture is authored around. `users`, `CURRENT_USER_ID` from `src/fixtures/users`. Later modules export `catalog`, `content`, `progress`, `assessment`, `activity` in their own files.

**What a reader must understand:** Fixtures hold facts — the irreducible data a screen displays comes from — not the values a UI computes from those facts. A learner's course progress is *derived* from lesson completions, so it lives in a query, not a fixture row. A grading scheme's band letters are facts the scheme owns, but a grade itself is computed by matching a numeric score against those bands, so a stored grade carries the score (fact), not the letter (computed). The `REFERENCE_NOW` constant exists because pinning a test to "right now" means it passes today and fails next month for no visible reason — date-gated content release and the dashboard's current-week window both depend on knowing *when* the test speaks from.

**Why it is this way:** A fixture that stores a derived value is an accidental second copy of a computation. When the two diverge — the computation changes and the fixture does not — the fixture looks like ground truth but silently contradicts the real answer. The scanner in `fixtures.test.ts` guards this by reading every fixture file and hunting for keys like `progress`, `percent`, `grade` — words the UI owns the responsibility to compute. It cannot catch what it does not name, so the list is tightly scoped to *derived values* the design has surfaced, not every hypothetical computed field that could exist. A convention — "don't store computed values" — would work until it doesn't, and the cost of discovering it has been violated is high. A scanner that fails the build is cheaper to read than a comment, and it cannot accidentally pass.

**Wiki page this feeds:** Architecture-Overview.md

## Grade rollups: an ungraded category and why renormalization exists

**Audience:** Contributors building the gradebook view or anything that turns grade rows into a course percentage or letter.

**Public surface:** `gradeCategories`, `gradeItems`, `grades`, `gradingSchemes` in `src/fixtures/assessment`. `GradeCategory`, `GradeItem`, `Grade`, `GradingScheme` in `src/fixtures/types`.

**What a reader must understand:** PSY101's Final Exam category (`gcat_psy101_final`) has a grade item — `gitm_psy101_final_1`, the comprehensive final — but no row in `grades` references it. That is not missing data; it is the fact of the matter. The exam has not happened yet, so there is nothing to average in. A course percentage that divided by all 100 weighted points regardless of what has actually been graded would under-report every ungraded student's standing until the last item closes out — every learner would look worse than they are, right up until the final category posts. Computing a course grade therefore means renormalizing: summing only the weights of categories that have at least one grade, scaling those weights back up to 100, and averaging against that adjusted total. For PSY101 that renormalizes 40/20/10 (Assignments/Quizzes/Participation) against a 70-point base instead of the full 100 — which is why the design can show a B+ for a student who has not sat the final exam at all.

**Why it is this way:** A fixture that stored a precomputed course percentage or letter would have to be updated by hand every time a grade posted, and nothing would catch it going stale. Storing only categories, items, and the grade rows that actually exist keeps "what has been graded" and "what has not" a fact a query can see directly — a category with items but zero matching rows in `grades` is, by construction, ungraded. PHY101, PHI102, and POL101 go further and have no `gradeCategories` at all, which is why their course view shows an em-dash instead of a percentage: there is nothing yet to renormalize against.

**Deviation from the source design — the overdue notice's course:** `src/fixtures/activity.ts`'s `activityEvents` reproduces the source design's overdue-notice copy, but the design names a course code that has no entry in this catalog. Inventing a course to match it, or leaving the notice pointing at nothing, would both be worse than the alternative taken here: the notice now names SOC101, a course Donna is actually enrolled in, with an inline comment at the row explaining the substitution.

**Wiki page this feeds:** Architecture-Overview.md

## Catalog and content: computing unit state from a release rule

**Audience:** Contributors working on the course catalog, unit navigation, or anything that decides whether a learner can open a given unit.

**Public surface:** `terms`, `courses`, `enrollments` in `src/fixtures/catalog`; `units`, `lessons`, `transcriptCues` in `src/fixtures/content`. The `ReleaseRule` type in `src/fixtures/types` — `{ kind: 'immediate' }`, `{ kind: 'afterUnit', unitId }`, or `{ kind: 'onDate', at }`.

**What a reader must understand:** A unit's `release` field is a fact — a rule for when the unit opens — not a stored "locked/available/done" label. Every unit is `immediate` except the last unit of PSY101, SOC101, MAT201, and PHY101, each of which is `afterUnit`, pointing at its own course's second-to-last unit. Whether that gate is actually open is a question the release rule answers together with a learner's completions, computed at read time; nothing in these fixtures records the answer directly. The `onDate` variant exists in the type but no fixture here uses it — it is exercised later with synthetic input built specifically to test date-gated release, rather than mixed into the catalog's steady-state data.

**Why it is this way:** Four courses in the catalog end in a capstone — a final exam, a closing unit — that only makes sense after the material before it. Gating that unit behind its predecessor, rather than behind a fixed date or a hand-set "locked" flag, ties the lock to actual progress: a learner who finishes early sees it open early, and one who falls behind sees it stay closed, without anyone having to update a stored state as they move through the course. Storing `afterUnit` as a fact and deriving openness from it keeps that behavior correct automatically, the same way the fixture layer as a whole avoids storing any value the UI is responsible for computing.

**Wiki page this feeds:** Architecture-Overview.md

## Deriving unit state from release rules and completion

**Audience:** Contributors building the course navigation, deciding which units are open to a learner, or anything that displays the stepper showing how many units are done, current, or locked.

**Public surface:** `deriveUnitStates` function from `src/server/derive/unit-state.ts`. Consumes `units`, `lessons`, `progress` from fixtures, and returns a map of unit ID to `UnitState`, where `UnitState` is `'done' | 'current' | 'available' | 'locked'`.

**What a reader must understand:** A unit's state is never stored. It is computed once per course from three facts: the release rules that gate each unit, the lessons in each unit and which are required, and which lessons the learner has completed. The derivation runs for the whole course at once, not per unit — a unit's state may depend on whether another unit is complete, and those dependencies can chain (`afterUnit` rules), so resolving state for one unit in isolation could lead the caller and the function to disagree about the facts. A unit is `done` when all its required lessons are complete, or when it has no required lessons at all. A unit is `current` when it is released and at least one lesson has been started but not all required lessons are done. A unit is `available` when it is released, has no started lessons, and is not yet complete. A unit is `locked` when its release rule has not been satisfied — the date gate has not passed, or the predecessor unit is not yet complete. The function prevents infinite recursion when release rules form a cycle, throwing an error immediately rather than looping.

**Why it is this way:** Storing unit state as a persistent field would create a stale-data problem: every time a learner completes a lesson, the unit's stored state would need updating, as would any other unit that depends on it via an `afterUnit` rule. Deriving the state instead from immutable facts — the release rules, the lesson structure, and the completion records — keeps the answer self-evident and up-to-date. The `now` parameter is passed in explicitly rather than read from the system clock; a test that consulted `Date.now()` would pass today and fail silently next month when a release date changed, so all unit-state derivation is deterministic and can be relied upon for testing.

**Wiki page this feeds:** Architecture-Overview.md

## Course and lesson progress: rounding order and what counts

**Audience:** Contributors building the course card, unit stepper, or lesson player that show how far a learner has gotten.

**Public surface:** `deriveCourseProgress` from `src/server/derive/course-progress.ts`; `deriveLessonProgress` and `remainingSeconds` from `src/server/derive/lesson-progress.ts`. All three take `Lesson` and `LessonProgress` rows from `src/fixtures/types` and return plain numbers — no course or lesson row stores a percentage.

**What a reader must understand:** `deriveCourseProgress` counts completed required lessons against the required lesson count only; optional lessons never enter either side of the ratio, so adding optional material to a course cannot move its percentage. `deriveLessonProgress` treats a `completedAt` timestamp as authoritative: a lesson someone finished reports 100 no matter what `positionSeconds` says, because a learner can mark a video done without having scrubbed to its final second. With no progress row, or a lesson whose `durationSeconds` is zero or negative, it returns 0 rather than dividing by a duration that isn't there. `deriveLessonProgress` clamps its result to 0–100 explicitly, with `Math.max`/`Math.min`, because a recorded position can genuinely run past a lesson's duration or below zero. `deriveCourseProgress` needs no such clamp: `complete` is computed by filtering `required` itself, so its count can never exceed `required.length` and never falls below zero — the ratio cannot leave 0–1 by construction, so rounding it to a percentage cannot leave 0–100 either. `remainingSeconds` walks a set of lessons once, skips anything with a `completedAt`, and subtracts whatever position is on record from anything still open, so it reports only the time actually left to watch — the figure the lesson screen uses to show time remaining across a unit.

**Why it is this way:** Both percentage calculations multiply by 100 before dividing by the total — `complete * 100 / total`, not `complete / total * 100`. Division introduces a binary floating-point remainder that a later multiplication carries forward; multiplying first keeps the numerator exact for longer. Whether that remainder survives `Math.round` to change the displayed integer depends on the specific ratio involved — many ratios land on the same rounded value either way, but real divergences exist among ordinary lesson counts: 23 of 40 complete rounds to 58% multiplying first and 57% dividing first, because `23/40` computed directly lands a hair under the exact 0.575 that `23*100/40` produces. There is no way to know ahead of time which of a catalog's lesson counts will land on a diverging ratio, so the safer order is applied unconditionally rather than case by case.

**Wiki page this feeds:** Architecture-Overview.md

## Computing a course grade: renormalization and why the letter is derived unrounded

**Audience:** Contributors building the gradebook view or anything else that turns a learner's grade rows into a course percentage or letter.

**Public surface:** `computeCourseGrade` and `letterFor` from `src/server/grading/compute.ts`. Consumes `GradeCategory`, `GradeItem`, `Grade`, `GradingScheme` from `src/fixtures/types` and returns `{ percent, letter } | null`.

**What a reader must understand:** `computeCourseGrade` walks each category, keeps only the items in it that have a matching row in `grades`, and computes that category's percentage from earned points over the possible points of those graded items — not every item the category owns. A category contributes to the rollup only if it has at least one graded item and those items' possible points sum to more than zero; otherwise the category is skipped entirely, and the categories that remain have their weights renormalized against each other rather than against the full 100 the scheme declares. `percent` is returned unrounded, and `letterFor` is applied to that unrounded value rather than to whatever a caller later rounds it to for display — a course sitting at 89.6% resolves to whichever band 89.6 belongs in, not the band its rounded 90% would land in. The function returns `null`, not a zero percent, when nothing at all is graded, including when a course has no grade categories at all: `src/fixtures/assessment.ts` documents that PHY101, PHI102, and POL101 have no categories for exactly this reason, and the design renders that absence as an em-dash rather than a number that implies a score already exists.

**Why it is this way:** Weighting every category against the full declared 100 regardless of what has actually been graded would silently under-report a learner's standing until every category posts — a final exam worth 30% of a course that has not happened yet would drag the running total down by nearly a third for the entire term, not because the learner performed badly but because there is nothing there yet. Renormalizing keeps the percentage answering the only question it can honestly answer before a course finishes: how is this learner doing on what has actually been graded. This is also why the function lives in `src/server/grading/` rather than beside the read-only derivations in `src/server/derive/`: it already carries this renormalization policy, and the weighting rule is expected to keep growing — dropped-lowest scores, late penalties, excused items all modify how a category's percentage is computed, and belong next to the rule they modify rather than layered onto code that started out only reading facts.

**Wiki page this feeds:** Architecture-Overview.md
