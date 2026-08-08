# Course journey — engineering notes

Written as each area lands; consolidated into the wiki once the course journey is complete.

## Fixtures: storing facts, not derived values

**Audience:** Contributors writing fixture data for tests or future database seeds.

**Public surface:** Fixture modules in `src/fixtures/` exporting row types and reference data, consumed by tests and derivation queries. `REFERENCE_NOW` from `src/fixtures/now` pins the instant every fixture is authored around. `users`, `CURRENT_USER_ID` from `src/fixtures/users`. Later modules export `catalog`, `content`, `progress`, `assessment`, `activity` in their own files.

**What a reader must understand:** Fixtures hold facts — the irreducible data a screen displays comes from — not the values a UI computes from those facts. A learner's course progress is *derived* from lesson completions, so it lives in a query, not a fixture row. A grading scheme's band letters are facts the scheme owns, but a grade itself is computed by matching a numeric score against those bands, so a stored grade carries the score (fact), not the letter (computed). The `REFERENCE_NOW` constant exists because pinning a test to "right now" means it passes today and fails next month for no visible reason — date-gated content release and the dashboard's current-week window both depend on knowing *when* the test speaks from.

**Why it is this way:** A fixture that stores a derived value is an accidental second copy of a computation. When the two diverge — the computation changes and the fixture does not — the fixture looks like ground truth but silently contradicts the real answer. The scanner in `fixtures.test.ts` guards this by reading every fixture file and hunting for keys like `progress`, `percent`, `grade` — words the UI owns the responsibility to compute. It cannot catch what it does not name, so the list is tightly scoped to *derived values* the design has surfaced, not every hypothetical computed field that could exist. A convention — "don't store computed values" — would work until it doesn't, and the cost of discovering it has been violated is high. A scanner that fails the build is cheaper to read than a comment, and it cannot accidentally pass.

**Wiki page this feeds:** Architecture-Overview.md

## Catalog and content: computing unit state from a release rule

**Audience:** Contributors working on the course catalog, unit navigation, or anything that decides whether a learner can open a given unit.

**Public surface:** `terms`, `courses`, `enrollments` in `src/fixtures/catalog`; `units`, `lessons`, `transcriptCues` in `src/fixtures/content`. The `ReleaseRule` type in `src/fixtures/types` — `{ kind: 'immediate' }`, `{ kind: 'afterUnit', unitId }`, or `{ kind: 'onDate', at }`.

**What a reader must understand:** A unit's `release` field is a fact — a rule for when the unit opens — not a stored "locked/available/done" label. Every unit is `immediate` except the last unit of PSY101, SOC101, MAT201, and PHY101, each of which is `afterUnit`, pointing at its own course's second-to-last unit. Whether that gate is actually open is a question the release rule answers together with a learner's completions, computed at read time; nothing in these fixtures records the answer directly. The `onDate` variant exists in the type but no fixture here uses it — it is exercised later with synthetic input built specifically to test date-gated release, rather than mixed into the catalog's steady-state data.

**Why it is this way:** Four courses in the catalog end in a capstone — a final exam, a closing unit — that only makes sense after the material before it. Gating that unit behind its predecessor, rather than behind a fixed date or a hand-set "locked" flag, ties the lock to actual progress: a learner who finishes early sees it open early, and one who falls behind sees it stay closed, without anyone having to update a stored state as they move through the course. Storing `afterUnit` as a fact and deriving openness from it keeps that behavior correct automatically, the same way the fixture layer as a whole avoids storing any value the UI is responsible for computing.

**Wiki page this feeds:** Architecture-Overview.md
