# Repository Assessment — December 30, 2026

**Commit reviewed:** `e5618b5` (`main`)

## Executive Summary

Olive LMS is currently a **fixture-backed learner UI prototype** with an unusually strong testing and accessibility scaffold, paired with significant gaps in end-to-end functionality, several concrete UI/logic bugs, and a notable amount of dead code and inert UI.

- **What is built:** Seven fixture-driven learner routes (`/dashboard`, `/courses`, `/courses/[course]`, `/courses/[course]/units/[unit]/lessons/[lesson]`, `/planner`, `/grades`, `/notifications`), a `/design-system` showcase, pure derivation/grading logic, an email adapter layer, a single `organizations` Drizzle table/migration, and comprehensive unit/E2E/WCAG test suites.
- **What is not yet built:** Real persistence beyond `organizations`, authentication/RBAC, mutations (Server Actions), all `(teach)` and `(admin)` screens, and secondary learner screens (`/messages`, `/profile`, `/search`, `/settings`, `/support`).
- **Key finding:** While the pure derivation layer and automated WCAG contrast verification are genuinely well engineered, close inspection surfaces 10+ concrete bugs/UX gaps, dead production modules, an unused dependency, broken Tailwind animation classes, and heavy comment/test bloat.

---

## What Works Well

1. **Fact-only data model & clean read seam**
   - Every learner screen calls a single `async` view-model query under `src/server/queries/` and renders the returned view model.
   - Pure derivation functions (`src/server/derive/`, `src/server/grading/compute.ts`) compute progress, unit locks, overlap columns, and renormalized grades from raw facts.
   - `src/fixtures/fixtures.test.ts` AST-scans fixtures to prevent derived keys from sneaking into source data, and `src/server/derive/parity.test.ts` pins derived values against expected outputs.

2. **Automated accessibility & token-driven design system**
   - `src/app/theme.css` cleanly splits raw brand palette tokens from WCAG AA-safe semantic pairs (ADR 0002).
   - `src/app/theme.contrast.test.ts` verifies WCAG 1.4.3 (text), WCAG 1.4.11 (non-text focus rings, control borders, seek rail, unread ring), composited-alpha surfaces, and `forced-colors` fallbacks across light and dark themes, reading live Tailwind opacity values and scoped focus overrides directly from component source.
   - Playwright E2E tests combine `@axe-core/playwright` scans with real-browser geometry assertions (`e2e/geometry.spec.ts`).

3. **Deterministic clock & UTC safety**
   - Functions take an explicit `now` timestamp instead of reading the system clock.
   - `src/lib/date-safety.test.ts` AST-scans all non-test `.ts`/`.tsx` files under `src/` to reject local-timezone `Date` getters.

4. **Self-hosting foundations**
   - Single Next.js deployable + PostgreSQL (ADR 0001), `org_id` tenant scoping from the initial migration (ADR 0004), loopback-bound local services in `docker-compose.yml` (Postgres, MinIO, Mailpit), and vendor-neutral adapter interfaces in `src/server/adapters/types.ts` with SMTP as a first-class transport.

---

## Concrete Bugs & Edge Cases

### 1. Unreachable lessons on newly enrolled (`available`) and completed (`done`) units

- **Files:** `src/server/queries/course-detail.ts` (L78–L96), `src/components/olive/course/course-journey.tsx` (L194–L216), `src/components/olive/lesson/lesson-progress-stepper.tsx` (L73–L91)
- **Issue:** `getCourseDetail` only builds `detail` (the card containing the `Start` link) when `state === 'current'`, and `CourseJourney` renders unit rows as plain non-clickable `<li>` elements.
- **Impact:** For newly enrolled courses like `PHI102` and `POL101` (whose first unit is `available`, not `current`), **no link to any lesson renders on the course page**. Learners cannot start lesson 1 from the course page, cannot revisit `done` units, and cannot click sibling lessons in `LessonProgressStepper`.

### 2. Broken Tailwind animations in `Sheet` and `DropdownMenu`

- **Files:** `src/components/ui/sheet.tsx` (L41–L72), `src/components/ui/dropdown-menu.tsx` (L57–L60, L243–L246), `package.json`, `src/app/globals.css`
- **Issue:** Both primitives rely on `animate-in`, `animate-out`, `fade-in-0`, `fade-out-0`, `zoom-in-95`, `zoom-out-95`, `slide-in-from-*`, and `slide-out-to-*` classes, but neither `tailwindcss-animate` nor `tw-animate-css` is installed or imported.
- **Impact:** All 16 lines of open/close transition classes compile to nothing at runtime.

### 3. `ScoreRing` text overflows its 76px circle

- **File:** `src/components/olive/grades/score-ring.tsx` (L65–L79)
- **Issue:** Renders `value` at `text-lg` (`18px` bold) inside a `size-[76px]` circle (`54px` inner width after `border-[3px] px-2`), stacked above a `"Course status"` pill.
- **Impact:** Multi-character status values (`"In-progress"`, `"Complete"`) overflow the circle visually instead of scaling down.

### 4. Planner week view: missing "now" line, missing weekends, broken mobile layout, and no date navigation

- **Files:** `src/server/queries/planner.ts` (L212–L227), `src/components/olive/planner/week-grid.tsx` (L59–L100), `src/components/olive/planner/mini-calendar.tsx` (L106–L115)
- **Issues:**
  - `getPlanner` computes `nowLine` only against `dateIso` rather than checking whether `now` falls in any column of the displayed week, and `PlannerWeekGrid` only renders it when `day.dateIso === view.dateIso`. Viewing `/planner?view=week&date=2026-05-18` (Monday of the current week) hides the current-time marker on Wednesday `2026-05-20`.
  - `PlannerWeekGrid` hardcodes Mon–Fri (`WEEKDAY_LABELS`) — weekend events/due dates are dropped — and uses a rigid `60px repeat(5, 1fr)` grid with no horizontal overflow handling on narrow viewports (E2E scans skip `375px` for planner, grades, and notifications).
  - `MiniCalendar` passes `hideNavigation` with no `mode` or `onSelect`. There is **no UI control anywhere on `/planner` to change dates**; users must hand-edit `?date=YYYY-MM-DD` in the URL.

### 5. Course "Grade book" tab drops course context

- **File:** `src/app/(learn)/courses/[course]/page.tsx` (L25–L30)
- **Issue:** Hardcodes `{ label: 'Grade book', href: '/grades' }` instead of using `gradesHref(view.id)` from `src/lib/routes.ts`.
- **Impact:** Clicking **Grade book** from SOC101 or MAT201 navigates to PSY101's default gradebook rather than the course being viewed.

### 6. `format.ts` week-alignment mismatch and broken pluralization

- **Files:** `src/lib/format.ts` (L47–L54, L62–L76, L106–L124), `src/server/queries/dashboard.ts` (L62–L70)
- **Issues:**
  - `formatWeekLabel` slices 7-day spans starting from `termStartsOn` without aligning to Monday, while `dashboard.ts`'s `currentWeekWindow` always aligns Monday–Sunday. For any term whose start date is not a Monday, the dashboard heading date span and the displayed week's events will disagree.
  - `formatRelative` renders `"1 mins ago"` / `"1 hours ago"` and silently clamps future instants to `"Just now"`.
  - `formatDurationLabel` renders `"1 hr 1 mins"` and `"2 hr 30 mins"` (never pluralizes `hr`; always pluralizes `mins` even for 1).

### 7. `src/db/client.ts` evaluates `getEnv()` eagerly and lacks an HMR pool singleton

- **File:** `src/db/client.ts` (L6–L11)
- **Issue:** The comment states that calling `getEnv()` keeps importing the module side-effect free, but `postgres(getEnv().DATABASE_URL, { max: 10 })` executes at top-level module evaluation time and throws immediately if env vars are unset. It also lacks `globalThis` caching to prevent connection pool leaks during Next.js dev HMR reloads.

### 8. SendGrid adapter sends empty-string `text` and mutates global SDK state

- **File:** `src/server/adapters/email/sendgrid.ts` (L4–L12)
- **Issue:** Passes `text: message.text ?? ''`. SendGrid's v3 Mail Send API rejects empty-string content values (`400 Bad Request`) when `message.text` is omitted; `text` should be omitted unless non-empty. Calling `sendgrid.setApiKey(apiKey)` also mutates module-level singleton state instead of instantiating `new MailService()`.

### 9. Dashboard column layout assumption & `buildContinueLesson` enrollment gap

- **Files:** `src/app/(learn)/dashboard/page.tsx` (L55), `src/server/queries/dashboard.ts` (L88–L115)
- **Issues:**
  - `DashboardPage` hardcodes `lg:grid-cols-[1.05fr_1.05fr_1fr]`, assuming exactly two scheduled unit columns plus the Updates card.
  - `buildContinueLesson` filters `lessonProgress` by `userId` without checking `enrolledCourseIds` or unit lock state; progress from a dropped course or re-locked unit produces a `Continue` link that resolves to `404`.

### 10. Accessibility inconsistencies

- **Files:** `src/components/olive/course/course-list-row.tsx` (L105), `src/components/ui/sheet.tsx` (L100)
- **Issues:**
  - `CourseListRow` wraps each course in its own private `<Accordion>`, breaking Radix's ARIA APG roving-tabindex arrow navigation across rows on `/courses` (the same issue `GradeWeek` explicitly avoids).
  - `SheetContent`'s close button applies `opacity-70` directly to the icon without contrast verification.

---

## Dead Code, Unused Dependencies & Inert UI

### Dead production modules (never imported outside tests)

- `src/db/client.ts` (`db`, `Database`)
- `src/server/adapters/email/index.ts` (`createEmailTransport`) and its provider modules (`resend.ts`, `sendgrid.ts`, `smtp.ts`); `getEnv()` in `src/lib/env.ts` also has no live production caller.

### Unused direct dependency

- `date-fns` in `package.json` (L44) is imported nowhere in the repository and is not a peer dependency of `react-day-picker@10.0.1` (which depends only on `@date-fns/tz`).

### Stub routes (15 of 24 routes are 9–11 line placeholders)

- `(admin)`: `/admin`, `/admin/catalog`, `/admin/identity`, `/admin/operations`, `/admin/people`
- `(teach)`: `/teaching`, `/teaching/content`, `/teaching/grading`, `/teaching/insights`, `/teaching/roster`
- `(learn)`: `/messages`, `/profile`, `/search`, `/settings`, `/support`

### Inert UI controls across implemented screens

- `src/components/olive/shell/app-header.tsx`: `<form role="search">` has no `onSubmit`/`action`; Messages button hardcodes `"25"` and does nothing; Notifications bell hardcodes a red dot and doesn't link to `/notifications`; Chat and Sign out have no handlers; Avatar hardcodes `"DL"`.
- `src/components/olive/shell/sidebar-rail.tsx` (L101–L107): Sign out `<button>` has no `onClick`.
- `src/app/(learn)/dashboard/page.tsx` (L41–L44): `Filters` button has no `onClick`.
- `src/app/(learn)/courses/[course]/page.tsx` (L25–L30): `Syllabus` and `Resources` tabs are non-interactive `<span>`s.
- `src/components/olive/shell/fab.tsx`: only displays a static toast.
- `src/components/olive/lesson/lesson-player.tsx`: Play/Pause flips an icon with no media playback; `Mark complete` only updates local button state (does not update the stepper or persist).

### Dead DOM, unused query fields, unused primitives, icons & tokens

- **Invisible "fade" DOM:** `src/components/olive/activity-feed.tsx` (L52–L56) renders `<div data-fade className="pointer-events-none h-6 bg-linear-to-b from-transparent to-card" />` *below* the `<ul>` on a `bg-card` parent — fading `transparent` to `card` on top of `card`, which produces an invisible 24px empty spacer.
- **Unused view-model fields:** `unreadCount` from `src/server/queries/notifications.ts` (L44) is discarded by `src/app/(learn)/notifications/page.tsx` (L12) and ignored by `AppHeader`; `actorName` in `src/server/queries/course-detail.ts` (L130) is never rendered.
- **Only rendered on `/design-system`:** `src/components/olive/theme-toggle.tsx` (no dark-mode toggle is reachable in the app shell), `src/components/ui/skeleton.tsx`, `src/components/ui/switch.tsx`, `CardContent`, `SheetDescription`.
- **Unused in production:**
  - 19 of 50 icon entries in `src/components/olive/icon.tsx` (`menu`, `help`, `play-c`, `lock-line`, `check-c`, `caret-down`, `caret-up`, `expand`, `contract`, `trash`, `star`, `star-f`, `paperclip`, `reply`, `more-h`, `more-v`, `volume`, `upload`, `send`).
  - 10 CSS tokens in `src/app/theme.css` (`--olive-2`, `--accent-orange`, `--accent-blue-deep`, `--accent-purple`, `--chart-1` through `--chart-5`, plus mapped `--accent-foreground`).
  - ~16 unused shadcn subcomponents across `dropdown-menu.tsx`, `sheet.tsx`, `table.tsx`, `avatar.tsx`, `badge.tsx`, `button.tsx`.
- **Synchronous query outlier:** `defaultGradebookCourseId` (`src/server/queries/gradebook.ts`, L38) is synchronous unlike the 7 `async` queries; accepting optional `courseId?: string` inside `getGradebook` keeps the DB seam uniform.

---

## Codebase & Test Audit Observations

| Metric                              | Count      |
| ----------------------------------- | ---------- |
| Non-test TS/TSX lines in `src/`     | 9,736      |
| Comment lines in non-test `src/`    | 2,133 (21.9%) |
| Unit test lines in `src/` (74 files)| 7,623      |
| E2E test lines in `e2e/`            | 818        |
| Markdown documentation in `docs/`   | 5,185      |

- **Prose bloat & inaccurate comments:** More than one-fifth of production source consists of multi-paragraph comments comparing code against the original design mock. Some comments are factually inaccurate — for example, `src/components/olive/notifications/notification-row.tsx` (L61–L72) claims the `-z-10` wash span paints *"behind the row's own always-present `bg-card`"* (per CSS stacking contexts, `-z-10` inside `isolate` paints *above* the stacking context root's `bg-card` and *below* in-flow children; painting behind opaque `bg-card` would hide it completely).
- **Mocked-out & ceremonial tests:**
  - `src/server/adapters/email/email.test.ts` completely mocks `resend`, `@sendgrid/mail`, and `nodemailer`, which is why it did not catch the SendGrid `text: ''` API violation and never exercises SMTP against the Mailpit container in `docker-compose.yml`.
  - `src/db/schema/organizations.test.ts` mirrors Drizzle column declarations back as assertions.
  - `src/components/ui/data-slot-convention.test.ts` is 160 lines enforcing `data-slot` attributes that almost nothing in the app reads.
  - `src/lib/governance.test.ts` asserts static strings in `LICENSE`, `AUTHORS`, `.gitignore`, and `CODEOWNERS`.

---

## Strategic Recommendations Before Going Further

1. **Fix the broken learner UX first:** Make `available` and `done` units navigable on `/courses/[course]`, fix the `Grade book` tab URL, make `/planner` dates selectable and fix week-view `nowLine`/mobile layout, fix `ScoreRing` sizing, install `tw-animate-css` (or drop the dead animation classes), fix `format.ts`, and wire `AppHeader` links + `unreadCount`.
2. **Prune dead weight & trim inline essays:** Remove `date-fns`, remove the invisible `ActivityFeed` spacer, fix `src/db/client.ts` lazy initialization + dev singleton, fix `sendgrid.ts`, and keep design-handoff history in `docs/notes/` rather than multi-paragraph inline comments.
3. **Plan for real timezones before writing the DB schema:** Store UTC instants in Postgres, keep server math UTC-safe, and pass an explicit institution/user IANA `timeZone` into planner windows, due-date week bucketing, and relative date formatting.
4. **Move from fixtures to a vertical slice of real LMS functionality:** Define core Drizzle tables (`users`, `courses`, `enrollments`, `units`, `lessons`, `lesson_progress`, `grade_categories`, `grade_items`, `grades`, `notifications`), add authentication/session + multi-role RBAC (supporting users who are simultaneously a student in one course and TA/instructor in another, plus a local auth fallback for self-hosters without an IdP), and ship real Server Actions for at least one complete teach → learn → grade loop.
5. **Packaging & contributor readiness:** Broaden `engines.node` in `package.json` beyond Node 20 (`>=20.19 <21`), add a production `Dockerfile` to realize ADR 0001's single-container deployment goal, and expand `README.md` with screenshots, roadmap, and wiki links.
