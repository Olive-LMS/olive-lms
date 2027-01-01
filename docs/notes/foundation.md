# Foundation — Engineering Notes

Reference facts about each part of the foundation.
Source material for the contributor wiki.

## Project scaffold and toolchain

**Audience:** contributor
**Public surface:** `cn()` from `src/lib/utils.ts`; scripts `dev`, `build`,
`typecheck`, `lint`, `test`
**What a reader must understand:** Olive is a single Next.js 15 App Router
application in TypeScript strict mode. `cn()` merges class names and resolves
conflicting Tailwind utilities in favour of the last one.
**How to use it:**

```tsx
import { cn } from '@/lib/utils'
;<div className={cn('px-2', isWide && 'px-8')} />
```

**Gotchas:** `.gitignore` deliberately guards `.claude/`, `*.plan.md`,
`scratchpad/`, and `.superpowers/` — local planning artifacts must never be
committed. `package.json` declares `"engines": { "node": ">=24.15 <25" }`;
Node 24 is what CI runs and what the pinned `@types/node` targets, and 24.15
is the lowest Node 24 release `jsdom` accepts. Four dependencies are
held below the version `pnpm add` would install as latest, because latest
breaks this stack — this list is the record of why, since a manifest is
not the place for it:

| Package              | Held at | Why                                                                                                                           |
| -------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `typescript`         | 5.9.x   | TypeScript 7 removes the `ts.sys` API that Next 15's `next.config.ts` transpilation calls, breaking `next lint`/`next build`. |
| `eslint`             | 9.x     | ESLint 10 exceeds the `^9` peer range of `eslint-plugin-import`/`-react`/`-jsx-a11y`, which `eslint-config-next` depends on.  |
| `eslint-config-next` | 15.5.22 | Pinned to the installed Next release. The 16.x line targets Next 16 and its peer chain does not match Next 15.                |
| `@types/node`        | 24.x    | Matches the Node 24 runtime this project targets. Newer majors typecheck against API surface that does not exist at runtime.  |

Do not bump these blind: verify
`pnpm typecheck && pnpm lint && pnpm test && pnpm build` still pass after
any upgrade to them.
`.github/dependabot.yml` ignores `@types/node` from 25, the first major
`engines` refuses, so that no update proposes types for a Node the app cannot
run on. `scripts/dependabot.test.ts` fails when the two disagree.
**Why it is this way:** A single application rather than a split
frontend/API, because self-hosting reduces to one container plus a database,
which is the biggest factor in whether an open-source project gets deployed
at all.
**Wiki page this feeds:** Getting-Started.md

## Governance and contribution workflow

**Audience:** contributor
**Public surface:** `LICENSE`, `AUTHORS`, `README.md`, `CONTRIBUTING.md`,
`CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`, `.github/CODEOWNERS`,
`.github/pull_request_template.md`
**What a reader must understand:** Olive is licensed AGPL-3.0. Every change
lands on `main` through a pull request, with the `ci` check passing;
`.github/CODEOWNERS` asks `@fsader` and `@kpatel513` to review by default, and
the ruleset on `main` does not require their approval. The PR template asks
authors to confirm `pnpm check` passes, for UI changes that the change was
verified in the browser with screenshots in both light and dark, and for
structural changes that the architecture model is updated.
**How to use it:** Before opening a pull request, run `pnpm check` locally.
`CONTRIBUTING.md` documents Conventional Commits, the strict-TypeScript/no-`any`
rule, the token-only rule for brand colors, `lucide-react` as the only icon
source, and the adapter boundary for external services.
**Gotchas:** `src/lib/governance.test.ts` asserts these files exist with
specific content — it fails with `ENOENT` if `LICENSE`, `AUTHORS`, or
`.github/CODEOWNERS` are ever deleted, and it fails an assertion if
`.gitignore` stops guarding `.claude/`, `*.plan.md`, `scratchpad/`, or
`.superpowers/`. Treat those failures as a governance regression, not a
flaky test. `CODE_OF_CONDUCT.md` has no dedicated reporting address yet —
it says so explicitly instead of publishing a fake or personal one. This
blocks a real v1 release; it resolves once the project domain is
registered and a proper alias (e.g. `conduct@`) is published, at which
point the placeholder paragraph in `CODE_OF_CONDUCT.md` and the matching
note in `CONTRIBUTING.md`'s "Known gaps" section must both be replaced.
**Why it is this way:** The Contributor Covenant's default contact
placeholder is an email address. Publishing a maintainer's personal
address in a public repository is not a decision to make silently, and
inventing a plausible-looking address that nobody monitors (e.g.
`conduct@olive-lms.org` before the domain exists) would silently drop
real reports — worse than an honest gap. Until a project domain and
address exist, the document says the address is pending and points
reporters at maintainer GitHub profiles as an interim path.
**Wiki page this feeds:** none — the contribution workflow lives in
`CONTRIBUTING.md` at the repository root, which the wiki links to rather
than restating; there is no wiki page for it.

## Issue forms and labels

**Audience:** contributor, maintainer
**Public surface:** `.github/ISSUE_TEMPLATE/`, `.github/labels.json`;
`pnpm labels`, `syncLabels()` in `scripts/labels.ts`
**What a reader must understand:** There is one form for each of the
organisation's issue types, Feature, Bug and Task, and a form sets the type and
no label. `config.yml` turns blank issues off in the chooser and links questions
to Discussions and vulnerabilities to private reporting. `labels.json` is the
list of labels; nothing applies it until someone runs `pnpm labels`.
**Gotchas:** The script leaves alone a label that is on GitHub and not in the
file. GitHub reads forms from the default branch, so a change to one shows in the
chooser only after it is merged. `scripts/issue-forms.test.ts` checks the fields
a form needs, not GitHub's whole schema.
**Why it is this way:** The type already says what kind of work an issue is, so a
label saying it again could only disagree with it. The labels are JSON, which
Node reads without a library, and the script only creates and updates, because
deleting a label takes it off every issue that carries it.
**Wiki page this feeds:** none

## Environment configuration

**Audience:** self-hoster, contributor
**Public surface:** `parseEnv()` and `getEnv()` from `src/lib/env.ts`; the
exported `Env` type; `.env.example`
**What a reader must understand:** All runtime configuration is read
through one zod schema in `src/lib/env.ts`. `DATABASE_URL`, `APP_URL` and
`AUTH_SECRET` are always required, and a production process refuses the
`AUTH_SECRET` printed in `.env.example`. Email is optional: with
`EMAIL_PROVIDER`, `EMAIL_FROM`, `SMTP_URL`, `RESEND_API_KEY` and
`SENDGRID_API_KEY` all unset, validation passes and email is not configured.
Setting any of them requires `EMAIL_FROM` and the one API key or connection
string that matches `EMAIL_PROVIDER`, which is `smtp` unless set:
`SMTP_URL` for `smtp`, `RESEND_API_KEY` for `resend`, `SENDGRID_API_KEY`
for `sendgrid`. Setting `EMAIL_PROVIDER=resend` without `RESEND_API_KEY`
fails validation even though `RESEND_API_KEY` is an optional field in the
type, because a `superRefine` step cross-checks the chosen provider against
its key.
**How to use it:** Copy `.env.example` to `.env` and fill in real values.
To send email, set `EMAIL_FROM` and the key for your provider: `SMTP_URL`
for `smtp` (the default, backed by `mailpit` in local development),
`RESEND_API_KEY` for `resend`, or `SENDGRID_API_KEY` for `sendgrid`. In
application code, call `getEnv()` to read and validate `process.env` once
(the result is cached after the first call). Call `parseEnv(source)`
directly when validating a specific object instead of `process.env`, such
as in tests.
**Gotchas:** Configuration is reached through `getEnv()`, not a
module-level constant. Validating `process.env` eagerly at import time
would throw for anything that merely imports `env.ts` — including tests
and tooling — before an environment is loaded, since a shell or CI run
with no variables set would fail the moment the module was touched.
`getEnv()` defers validation to first call and caches the result;
`parseEnv()` remains available for validating an arbitrary source object
without touching `process.env` at all, which is what the test suite uses.
Anywhere you need the parsed configuration, import `getEnv()` and call
it — there is no `env` constant to import directly. The list of email
providers is not written out in this file: the `EMAIL_PROVIDER` enum, the
optional key fields, and the `superRefine` cross-check are all derived
from `PROVIDER_KEYS` in `src/server/adapters/email/providers.ts`, so
adding a provider means editing that object, not this schema.
**Why it is this way:** Provider/key pairing is enforced with a single
`superRefine` cross-field check rather than a discriminated union per
provider, so one failed `getEnv()` or `parseEnv()` call reports every
offending variable in one error message — a self-hoster fixes a
misconfigured deployment from one message instead of restarting the
process repeatedly to discover each missing variable in turn.
**Wiki page this feeds:** Getting-Started.md

## Design tokens and theming

**Audience:** contributor
**Public surface:** `src/app/theme.css` (brand and semantic custom
properties), the `@theme inline` block in `src/app/globals.css` (the
Tailwind utility mapping), and the self-hosted `Plus_Jakarta_Sans` variable
wired up in `src/app/layout.tsx`.
**What a reader must understand:** Every colour, radius, and shadow in the
product is a CSS custom property, not a literal. `theme.css` defines two
layers: raw brand values (`--olive`, `--olive-dark`, `--olive-mint`,
`--olive-pale`, the `--accent-*` set) and a semantic layer with the names
shadcn/ui components expect (`--background`, `--foreground`, `--primary`,
`--muted`, `--border`, `--ring`, `--destructive`, `--radius`, plus the
Olive-specific `--sidebar-w` and `--header-h`). `globals.css` never states
a colour itself — it only maps each semantic token onto a Tailwind
`--color-*`/`--radius-*`/`--shadow-*` variable inside `@theme inline`, so
`bg-primary`, `text-muted-foreground`, `rounded-lg`, and `shadow-card` all
resolve through the custom property rather than a value baked into the
utility. Dark mode is a second value set under a `.dark` selector on the
same names, activated by adding the `dark` class to an ancestor element —
there is no separate dark stylesheet or duplicated component logic.
**How to use it:** Reach every colour through a Tailwind utility or a
`var(--token-name)` reference — never a hex literal in a component.
Toggling appearance is one class: add `dark` to `<html>` (or any ancestor)
and every mapped token swaps to its dark value simultaneously, because the
mapping layer is shared and only the token values differ per selector.
**Gotchas:** Brand values live in exactly one place, `theme.css`. A
hard-coded colour anywhere in a component is a defect, not a shortcut —
it silently drifts from the brand the moment a token changes, and it
skips both the light and dark value in one stroke. Within `theme.css`,
the two layers follow different rules. The raw palette tokens —
`--olive*`, `--accent-*`, `--chart-*` — are transcribed verbatim from
the design and must not be adjusted, rounded, or "improved" even if a
value looks like it clashes. The semantic tokens layered on top of them
(`--primary`, `--secondary`, `--accent`, `--destructive`, and their
`-foreground` pairs) may differ from the raw values where contrast
requires it; where they do, the reason is in a comment beside them in
`theme.css`. Reach for the semantic tokens in a component — each is
contrast-checked against the `-foreground` colour it is paired with, so
a shadcn component used as shadcn intends (e.g. `bg-primary` with
`text-primary-foreground`) gets AA-compliant text for free. The raw
tokens read as more "on-brand" at a glance but several of them fail AA
once text sits directly on top of them, which is why they exist as a
separate layer: they are for fills, rails, dots, badges, and other
surfaces that never carry text of their own, not for anything a
`-foreground` colour will be painted onto. The dark-mode palette is not
a transcription at all — each dark value is chosen so its token holds
usable contrast on a dark surface, and `--primary` in particular
is deliberately lighter under `.dark` than under `:root`.
`--primary-hover` is the pressed/hover state for `--primary`, not a
third colour to introduce independently.
Contrast is not only a text concern, and the difference is where this
layer is easiest to get wrong. WCAG 1.4.11 asks for 3:1 from _non-text_
things a user has to perceive — a focus indicator, the boundary of a
control — and axe's `color-contrast` rule does not check any of them; it
evaluates text only. So three tokens carry that obligation instead, and
`src/app/theme.contrast.test.ts` is what enforces it. `--border` is a
decorative hairline with no threshold. `--input-border` is the boundary
of an interactive control and clears 3:1 on `--background`, `--card`, and
`--muted` in both themes (3.49/3.49/3.27 light, 4.07/3.76/3.52 dark);
shadcn's own `--input` resolves to it, so a component styled with
`border-input` inherits the guarantee. `--ring` is translucent — 1.31:1
light and 2.37:1 dark once composited — and is therefore _not_ the focus
indicator: `globals.css` paints an opaque `2px solid var(--primary)`
outline (4.59:1 light, 8.88:1 dark) and demotes `--ring` to a glow
outside it. `outline` rather than a `box-shadow` ring, because
`box-shadow` is not painted in forced-colors mode, and the rule sets no
`border-radius` of its own, because an outline already follows the
element's radius — a `border-radius` on the rule itself would fight
`rounded-full` on every Button. The radius ladder in `globals.css` is derived end to end from
`--radius` (`calc(var(--radius) - 8px)` for `sm` and so on) rather than
remapping one step, so it stays monotonic — 8/12/16/20/24/28/32/40px —
and a shadcn component copied in later cannot render tighter than a Card.
**Why it is this way:** Splitting `theme.css` (values) from `globals.css`
(wiring) means re-theming is a token swap in one file, not a rewrite —
unmodified shadcn/ui components read the same semantic names regardless
of which brand's values are loaded underneath them. The font is
served by the application from the `@fontsource-variable/plus-jakarta-sans`
package rather than linked from Google's CDN, so a self-hosted deployment
never makes an outbound request to a third party just to render text.
`next/font/local` reads it, not `next/font/google`, which downloads the font
during every build and fails the build when Google does not answer.
**Wiki page this feeds:** Design-System.md

## DESIGN.md

**Audience:** contributor
**Public surface:** `DESIGN.md`; `src/app/design-md.test.ts`
**What a reader must understand:** `DESIGN.md` is a short account of how Olive
looks and speaks, in [Google's open format](https://github.com/google-labs-code/design.md):
token values as data at the top, rules as prose below. Coding agents and design
tools read it before building a screen. `src/app/theme.css` is still where a value
is set. The test lists every colour a Tailwind class can name and fails when one
is missing from `DESIGN.md` or differs in either theme, and runs the format's own
linter, which measures the contrast of each component listed.
**Gotchas:** The linter also warns about each token no listed component uses.
The test leaves those out, because most tokens are for classes and not for one
component. The format is a draft, so the linter's version is worth reading about
before it is raised.
**Why it is this way:** shadcn/ui gives an agent working components and says
nothing about when to use which, or how Olive writes to people. The wiki page has
the full reasoning and is too long to read before every change. Copying the
values is what the format asks for, and a copy is only safe if something checks
it.
**Wiki page this feeds:** Design-System.md

## UI primitives

**Audience:** contributor
**Public surface:** `Button`/`buttonVariants`, `Badge`/`badgeVariants`,
and `Card`/`CardHeader`/`CardTitle`/`CardContent`, all under
`src/components/ui/`; `components.json` (the shadcn CLI's own
configuration file, describing where generated components land and which
aliases they import through).
**What a reader must understand:** These are shadcn/ui components —
`Button` and `Badge` built on `class-variance-authority` for their variant
props, `Card` a plain composed set of `forwardRef` `div` and heading
wrappers.
None of the three defines a colour, radius, or shadow of its own; every
class is a Tailwind utility that resolves through the token layer in
`src/app/theme.css` and `src/app/globals.css` — including the pill
colours, which are not literals but their own paired tokens
(`--pill-dark`/`--pill-dark-foreground`, `--pill-grey`/`-foreground`,
`--pill-blue`/`-foreground`, `--pill-yellow`/`-foreground`) sitting
alongside the semantic layer. That is what makes them "Olive" components
— swap the tokens and every instance of every variant repaints with no
component change. `Button` takes `size: 'sm' | 'default' | 'lg' |
'icon'` and one of six `variant`s, each with a distinct role: `olive` is
the primary call-to-action (solid brand green, white text); `mint` is its
secondary counterpart (solid pale green, dark text) for a supporting
action next to an `olive` one; `default` is a neutral filled button (card
surface, a soft shadow, and a `--input-border` edge) for a lower-emphasis
action; `outline` is the same neutral role but transparent instead of
filled, for when a visible edge matters without weight; `ghost` is
transparent with
no border at all, for the lowest-emphasis action such as "Cancel" or an
inline toolbar control; `destructive` is solid red with white text, for
actions that delete or otherwise can't be undone. `Badge` takes
`variant: 'default' | 'dark' | 'mint' | 'green' | 'red' | 'blue' |
'yellow' | 'grey'`, one per pill colour in the design. As status markers
they read conventionally: `green` for a completed or positive state,
`red` for an error or overdue one, `yellow` for pending or in-progress,
`blue` for informational, `mint` for a lighter positive state, `dark` and
`grey` for neutral or muted labels, and `default` for a plain label
carrying no status meaning.
**How to use it:**

```tsx
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'

<Button variant="olive">Start lesson</Button>
<Badge variant="green">Completed</Badge>
<Card>
  <CardHeader><CardTitle>Lesson 5</CardTitle></CardHeader>
  <CardContent>…</CardContent>
</Card>
```

Adding a further shadcn component (`Input`, `Select`, `Dialog`, …) gets
the Olive look for free as long as it is written the same way — styled
with `bg-primary`, `text-muted-foreground`, `rounded-lg`, and so on rather
than a literal colour, and passed through `cn()` so a caller-supplied
`className` can still override or extend it.
**Gotchas:** Every colour in all three components, including every
`Badge` pill and every `Button` hover state, resolves through a token —
there is no literal hex or bare `text-white` anywhere in
`src/components/ui/`. A pill colour that has no natural semantic-token
match (the design's dark-grey and light-grey labels, and its deeper blue)
still gets its own token pair rather than a hex literal, because a raw
palette value must never sit directly behind text — only the semantic
layer and these pill pairs are contrast-checked for that. Three `Button`
states carry a dedicated hover token rather than reusing another token or
falling back to opacity: `mint`'s hover is `--secondary-hover`, not
`--primary` — the same solid green `olive` sits on at rest — underneath
`mint`'s own dark text; `ghost`'s hover is `--primary-hover`, over a rest
state of `--primary-strong`, so its green text is legible on any surface; `destructive`'s hover is
`--destructive-hover` rather than a plain opacity fade, which would
silently drop contrast since no colour value appears in the class string
to signal that a check is needed. Each of the three tokens is checked
once, at its definition, and every consumer inherits that guarantee. Two
more things a call site is responsible for. `CardTitle` renders an
`<h3>` by default and takes `level={1..6}` to render any other heading
tag: which level a card's title should be depends on where the card sits
in the page's outline, not on the component, and a page whose cards are
the first tier under its `<h1>` has to ask for `level={2}` or the
document skips a level and fails axe's `heading-order` check.
`/design-system` does exactly that: its cards are the first tier under
the page's `<h1>`, so each passes `level={2}` explicitly rather than
accepting `CardTitle`'s default `<h3>`, which would skip a heading level
and fail axe's `heading-order` check. And the two neutral `Button`
variants, `default` and `outline`, both carry a `--input-border` edge
because neither has a fill that separates it from the surface behind
it — without that border, `default` on a Card would measure 1.00:1
against the card surface, with only a shadow standing in for a boundary,
and a shadow is not a boundary.
`components.json` sets `"tailwind": { "config": "" }` on
purpose — Tailwind v4 has no config file, so there is nothing to point it
at. `Button`'s `asChild` prop (via Radix `Slot`) renders the button's
classes onto its child element instead of wrapping it in a `<button>`,
for cases like a link that needs to look like a button.
**Why it is this way:** Building these three by hand from the shadcn
reference source, rather than running the generator CLI, keeps
`components.json`'s conventions and the project's pinned dependency
versions intact — the CLI would overwrite the former and install
whatever the latter resolve to at run time. `cva` centralises each
component's variant-to-class mapping in one place so a screen author
picks a variant name instead of assembling utility classes by hand, and
`cn()` on every component means a caller's own `className` merges with —
rather than silently losing to — the variant's classes. The pill and
hover tokens exist as a separate, small pair layer rather than reusing
`-foreground` tokens or ad-hoc opacity, because an opacity-based or
reused-token hover state changes contrast invisibly — nothing in the
class string signals that a check is even needed — where a named token
pair is checked once, at the point it's defined, and every consumer
inherits that guarantee for free.
**Wiki page this feeds:** Design-System.md

## Icon layer

**Audience:** contributor
**Public surface:** `Icon`, `IconName`, and `ICON_NAMES` from
`src/components/olive/icon.tsx`
**What a reader must understand:** Olive's icon set is drawn from
`lucide-react`, reached only through this one wrapper — feature code never
imports `lucide-react` directly. The wrapper's `ICONS` map pins each icon
name to a lucide component: the design's 50, and 12 more for controls the
design does not draw, such as the text editor's toolbar; `IconName` is `keyof typeof
ICONS` and `ICON_NAMES` is `Object.keys(ICONS)`, so both are derived from
the map rather than maintained by hand alongside it, and a name can't exist
in the type without also existing in the map. Three name pairs are
deliberate duplicates rather than missing icons, and they are not all the
same kind of duplicate: `star`/`star-f` share lucide's one `Star`
component but render differently, switched between outline and filled by
a `fill` prop — a real outline/fill distinction, the only one lucide
draws this way. `lock`/`lock-line` and `gear`/`settings` also share one
lucide component each (`Lock`, `Settings`), but lucide has no separate
outline/filled glyph for either, so those two pairs render identically.
**How to use it:**

```tsx
import { Icon } from '@/components/olive/icon'

<Icon name="bell" />
<Icon name="bell" aria-label="Notifications" />
```

An icon with no accessible name renders `aria-hidden="true"` and is
invisible to assistive technology, for icons that sit next to their own
visible text. Naming it — with `aria-label` or `aria-labelledby` — drops
the `aria-hidden` and adds `role="img"` instead, for an icon that is the
only content conveying meaning (e.g. an icon-only button). An empty
`aria-label` (`aria-label=""`) is treated as unlabelled rather than as an
accessible name, since an empty name would otherwise expose the icon to
assistive technology with nothing for it to announce.
**Gotchas:** `size` and `strokeWidth` default to 20 and 1.8 — lucide's own
defaults are 24 and 2 — so a call site only passes them when it needs a
size other than the standard one. Colour is never a prop, and the type
enforces it rather than just documenting it: `IconProps` omits `fill`,
`stroke`, `width`, and `height` from the underlying SVG props, so passing
any of them is a compile error, not just a style violation. Every icon
inherits `currentColor` from its surrounding text colour, so recolouring
an icon is a `className` (e.g. `text-destructive`) on the call site;
resizing one is the `size` prop, never a raw `width`/`height`. Adding an
icon the design doesn't call for is not free — it is one more entry a
future contributor has to reconcile against the handoff — so the map only
carries names a screen uses or the design specifies; a screen that needs
something new adds it, and the count in the icon test's length assertion,
when it changes, is a signal to re-check the map against the handoff rather
than a number to bump blind. An icon that points back or on along the line, or draws
lines of text from their edge, is also in `MIRRORED`, which turns it over where the
page reads from right to left.
**Why it is this way:** Routing every icon through one module means a
future icon-library change is a rewrite of `icon.tsx`, not a search-and-
replace across every screen that renders an icon. Correcting lucide's
size and stroke defaults once, here, means no call site carries a
`size={20} strokeWidth={1.8}` pair of its own to keep in sync with the
other 49.
**Wiki page this feeds:** Design-System.md

## Brand illustrations

**Audience:** contributor
**Public surface:** `CourseSummit` and `CourseStart` from
`src/components/olive/illustrations/course-summit.tsx` and
`course-start.tsx`, plus the `IllustrationProps` interface they share
(`{ size?: number; className?: string }`, defined once in
`course-summit.tsx` and imported by `course-start.tsx`).
**What a reader must understand:** These are the only two hand-authored
SVGs in the repository, and that is a closed set, not a precedent. Every
other glyph goes through `Icon` in `src/components/olive/icon.tsx` and
its `lucide-react` map. `CourseSummit` and `CourseStart` sit outside that
layer because they are brand assets rather than icons: each carries
several distinct fills and renders at 48–140px, a size and a fill count
where a single-stroke lucide glyph reads as noise, not a mark. They mark
the two ends of the course-journey track — `CourseStart` at the bottom,
where a learner begins, and `CourseSummit` at the top, the goal they are
climbing toward — which is what makes that screen read as a journey
rather than a bare progress bar. Reading either component's SVG only as
"we hand-author SVGs here" is exactly backwards; the correct reading is
"we hand-author exactly these two, and adding a third is a decision, not
a continuation."
**How to use it:**

```tsx
import { CourseSummit } from '@/components/olive/illustrations/course-summit'
import { CourseStart } from '@/components/olive/illustrations/course-start'

<CourseStart />
<CourseSummit size={140} />
```

Both default to the size the design calls for at their usual place in the
journey track — `CourseStart` to 100, `CourseSummit` to 88 — and those
defaults intentionally differ rather than sharing one constant, because
the two markers occupy different proportions of the layout. Either can
be resized with `size` and repositioned with `className`; neither prop
list should grow beyond that pair without a real need.
**Gotchas:** Both SVGs set their fills with `var(--token)` directly
rather than a Tailwind colour utility — correct here, and only here,
because the fills are structural to the artwork rather than styling
applied from outside, so `currentColor` and `fill-*` classes do not
apply. That is not licence to write a literal hex value: every `fill`
and `stroke` in both files still resolves to a custom property in
`theme.css` (`--olive`, `--olive-dark`, `--olive-pale`, `--olive-mint`,
`--accent-navy`, `--accent-yellow`, `--accent-yellow-2`, and
`--illustration-highlight` for the one facet that needs to stay white).
That highlight has its own token rather than borrowing an existing
`#FFFFFF` value — `--pill-dark-foreground`/`--pill-blue-foreground` would
have matched by value, but those belong to a badge's contrast pairing;
pointing a mountain glyph at one would couple two unrelated systems, so
that a future redesign retuning badge contrast could silently change the
illustration too, with nothing in either place hinting at the link.
`--illustration-highlight` is brand-fixed the same way the illustrations'
other tokens are — declared once under `:root` with no `.dark` override,
because both markers render identically in light and dark mode. Both
root elements carry `aria-hidden="true"` unconditionally — unlike `Icon`,
which conditions `aria-hidden` on whether the caller supplied an
accessible name, these two never take one, because they always sit
beside a visible text label that already carries the meaning; a screen
reader announcing "mountain graphic" next to the word "Summit" would be
redundant, not helpful.
**Why it is this way:** Keeping `IllustrationProps` defined once, in
`course-summit.tsx`, and imported by `course-start.tsx` means the two
markers share one prop contract instead of two interfaces that could
drift apart. Restricting hand-authored SVG to exactly these two files,
rather than treating them as the first of a general pattern, keeps the
icon layer's guarantee intact: everywhere else, a glyph's colour, size,
and stroke are controlled centrally through `Icon`, and only these two
brand marks opt out, for the specific reason above.
**Wiki page this feeds:** Design-System.md

## Adapter boundaries and email

**Audience:** self-hoster, contributor
**Public surface:** `src/server/adapters/types.ts` — `EmailTransport`,
`EmailMessage`, `EmailResult`, `IdentityClaims`, `IdentityProvider`,
`ObjectStorage`, `VideoHost`, `SearchIndex`; `createEmailTransport(env)`
from `src/server/adapters/email/index.ts`.
**What a reader must understand:** Every external service Olive talks to
— email, identity, object storage, video hosting, search — is reached
through an interface declared once in `src/server/adapters/types.ts`.
Application code depends on the interface, never on a vendor SDK. For email,
`createEmailTransport(env)` reads
`EMAIL_PROVIDER` (`resend`, `sendgrid`, or `smtp`) from the validated
`Env` and returns an `EmailTransport` backed by the matching
implementation in `src/server/adapters/email/` — `resend.ts`,
`sendgrid.ts`, or `smtp.ts`. `ObjectStorage` is covered in
`docs/notes/assignments.md`, and `JobQueue` in `docs/notes/jobs.md`.
`IdentityProvider`, `VideoHost`, and
`SearchIndex` are declared in the same file with no
implementation yet; that is intentional, not an oversight — it means
nothing can be written against a specific identity, video, or
search vendor until the corresponding adapter exists.
**How to use it:** Set `EMAIL_FROM` and the one variable your provider
requires: `RESEND_API_KEY` for `resend`, `SENDGRID_API_KEY` for `sendgrid`,
or `SMTP_URL` for `smtp` (a connection string, e.g.
`smtp://user:pass@host:587`). `EMAIL_PROVIDER` is `smtp` unless set.
`src/lib/env.ts` rejects a partly configured deployment, so it is caught at
startup rather than at the first send. In application code, call
`createEmailTransport(getEnv())`: it returns `null` when email is not
configured, and an `EmailTransport` otherwise. Call
`transport.send({ to, subject, html, text? })` to send a message and read
`result.id` back. `/admin/operations` says whether email is configured.
Adding a fourth provider is a five-step recipe:
add its `provider: 'ENV_VAR_NAME'` entry to `PROVIDER_KEYS` in
`src/server/adapters/email/providers.ts` — that single entry is what
extends the `EMAIL_PROVIDER` enum, declares the new variable on the
schema, and adds it to the provider/key cross-check in `src/lib/env.ts`,
all of which derive from it; implement a
`create<Provider>Transport(...): EmailTransport` in its own
file under `src/server/adapters/email/` (the vendor SDK import is
confined to that one file, and it must read that SDK's real response
shape rather than one assumed from another provider — see Gotchas below
for what each of the three current SDKs actually returns); add its case
to the `switch` in
`src/server/adapters/email/index.ts`; add a `vi.mock()` for its SDK at
the top of `src/server/adapters/email/email.test.ts`, shaped like that
SDK's real response envelope, not copied from another provider's
fixture; and add its case — env, a realistic `successResponse` fixture,
`expectedId`, and a `simulateFailure()` that fails the mock the way that
SDK actually fails — to the `cases` array in the same file. No test may
ever reach the network; if a new provider's mock is missing or doesn't
intercept its SDK's import, the send in "sends a message and returns the
provider-issued id" will hang or throw a real HTTP error instead of
resolving instantly, which is the tell that the mock isn't wired up. The
acceptance bar is that the existing contract test in that file passes
unchanged against the new provider — no new test file, no
provider-specific assertion added to the suite; only the per-case
fixture differs.
**Gotchas:** All three transports are wrapped in one `guarded()` function
inside `index.ts` before being returned, so "no recipient" and "no
subject" are rejected identically by every provider without each
implementation re-checking them — a bare `resend.ts`/`sendgrid.ts`/
`smtp.ts` implementation only has to talk to its SDK, not validate input.
Which environment variable each provider needs is recorded exactly once,
in `PROVIDER_KEYS` in `src/server/adapters/email/providers.ts`. Both
`src/lib/env.ts` (its `EMAIL_PROVIDER` enum, its optional key fields, and
its `superRefine` cross-check) and `createEmailTransport` read that one
object, so the factory looks its credential up rather than asserting a
named field is present, and a provider cannot exist in the enum without
its key being required. That registry lives in its own module rather than
in `index.ts` because `env.ts` imports it and `index.ts` pulls in all
three vendor SDKs — importing it from there would close a cycle and drag
`resend`, `@sendgrid/mail`, and `nodemailer` into everything that merely
reads configuration. Each
vendor SDK reports success and failure in its own shape, and a test
built on the wrong assumption about that shape will keep passing even
though the transport misreads every response — a mock has to mirror the
real envelope, not a convenient guess, or it certifies nothing.
`resend`'s `emails.send()` never rejects on an API error; it always
resolves, either `{ data: { id }, error: null }` or
`{ data: null, error }`, so `resend.ts` must check `error` explicitly
and throw — treating a resolved promise as success without checking
`error` silently drops the message with no way for a caller to notice.
`@sendgrid/mail`'s `send()` resolves a `[ClientResponse, {}]` tuple, and
the accepted message's id is in the `x-message-id` response header on
`ClientResponse`, not anywhere in the body — SendGrid does reject its
promise on an API error, so only the id is at risk there, not failure
detection. Only `nodemailer`'s `info.messageId` is a plain,
directly-readable field. None of the three should ever fall back to a
placeholder string when an id can't be read — a placeholder makes "the
response could not be parsed" indistinguishable from "the message was
sent," which defeats the one guarantee this layer exists to provide; a
missing id is a thrown error, not a returned one. `email.test.ts` mocks
`resend`, `@sendgrid/mail`, and
`nodemailer` with `vi.mock` before importing the factory, and one
`describe.each` suite runs the same four assertions — send-and-match-id,
reject-no-recipient, reject-no-subject, reject-on-provider-failure —
against all three providers, with only the per-provider fixture varying
in shape. If a provider's mock is missing or fails to intercept its SDK's
import, an unmocked SDK call reaches the real API and fails on the fake
test credentials rather than silently passing, which is what makes the
mocked run trustworthy as evidence no test sends real mail.
`IdentityProvider`, `VideoHost`, and `SearchIndex` have
no backing implementation and must not be given one just to look
complete — a stub implementation would let feature code compile against
a vendor that was never actually chosen or configured.
**Why it is this way:** A self-hosted deployment must be able to point
Olive at whatever SMTP relay, identity provider, or storage bucket the
institution already runs, without editing application code — that is
what makes "open source" also mean "actually deployable elsewhere."
Declaring every interface up front, before it has a consumer, is what stops a future feature from importing a vendor SDK
directly out of convenience: the interface exists first, so there is
never a moment where the only way to reach that service is through one
vendor's client. The email contract test is written once, against the
interface, specifically so a fourth provider is validated by an
unmodified pre-existing suite rather than a new bespoke one that could
quietly assert something weaker.
**Wiki page this feeds:** Adapters.md

## Database and local stack

**Audience:** self-hoster, contributor
**Public surface:** `docker-compose.yml`; `drizzle.config.ts`; `getDb()` and the
`Database` type from `src/db/client.ts`; `organizations`, `Organization`,
and `NewOrganization` from `src/db/schema/organizations.ts` (re-exported
from `src/db/schema/index.ts`); the migration SQL under
`src/db/migrations/`; `applyMigrations` from `src/db/apply-migrations.ts`;
the `db:generate`, `db:migrate`, and `db:studio` scripts in `package.json`.
**What a reader must understand:** `docker-compose.yml` defines the three
services a local deployment runs alongside the application: `postgres`
(the database), `s3` (S3-compatible object storage), and `mailpit` (an
SMTP server that catches outbound mail locally instead of sending it,
with a web UI to inspect it). Drizzle ORM is the only path to the
database — `src/db/client.ts` exports `getDb()`, which connects to
`getEnv().DATABASE_URL` on first call, and every table lives under `src/db/schema/` re-exported
through `src/db/schema/index.ts`, which is also what `drizzle.config.ts`
points at to generate migrations. The root of it is
`organizations`: `id` (uuid, primary key), `name`, `slug` (unique),
`time_zone`, `locale`, and `created_at`. It is the tenant root every
institution-owned table references.
**How to use it:** From nothing — no containers, no database, no
`.env` — the full sequence is:

```bash
cp .env.example .env
docker compose up -d --wait postgres
pnpm db:migrate
```

The `--wait` flag is load-bearing: `docker compose up -d` on its own
returns as soon as the container process starts, not once Postgres has
finished initializing and is actually accepting connections, so a
migration run immediately afterward can hit "connection refused" on a
slow first boot. `--wait` blocks until the healthcheck each service
defines reports healthy, which for `postgres` means `pg_isready` is
succeeding. `pnpm db:migrate` applies every SQL file already committed
under `src/db/migrations/`; a self-hoster runs this, they do not need
`drizzle-kit generate` themselves. Confirm it worked with
`docker compose exec postgres psql -U olive -d olive -c '\d organizations'`,
which prints the table's six columns and its primary-key and
unique-constraint indexes. Bringing up the rest of the stack —
`docker compose up -d --wait` with no service name — also starts `s3`
(at `localhost:9000`, healthcheck against `/health`) and `mailpit` (web UI
at `localhost:8025`, healthcheck against `/readyz`). Olive keeps uploads in
a folder unless `STORAGE_PROVIDER` is `s3`, and sends no mail yet, so
neither is needed to run it. `--wait` here blocks until all three report
healthy. When the schema changes, run
`pnpm db:generate` to produce a new migration file under
`src/db/migrations/`, review it, commit it alongside the schema change,
then `pnpm db:migrate` to apply it. `pnpm db:studio` opens Drizzle's own
browser UI against whatever `DATABASE_URL` is currently set.
`pnpm db:migrate` is `src/db/migrate.ts`, which hands a connection string and a
folder of SQL to `applyMigrations`. That runs Drizzle's migrator and, on a
failure, says what Postgres said and which migration it was. It refuses a
database with a migration the folder does not have. `drizzle-kit
migrate` is not used, because it exits on a failure without printing the error.
**Gotchas:** `drizzle.config.ts` reads `process.env.DATABASE_URL` directly
rather than through the application's environment module — it is a
command-line tool that runs outside the running application and needs
only that one variable, not the full schema of email-provider keys and
the rest that the application's environment validation requires.
`drizzle-kit` and `src/db/migrate.ts` both pick `DATABASE_URL` up from a `.env`
file in the project root, so `cp .env.example .env` before running a `db:*`
script is what makes that work; there is nothing to export by hand. `src/db/client.ts` reads
configuration through `getEnv()`, not a bare import of a parsed value —
resolving and validating the environment happens the first time `getDb()` is
called, not merely imported, so nothing that imports this module
transitively (a test, a build step, a tool that never queries the
database) is forced to have a full, valid environment just to load. The
Postgres, S3, and Mailpit credentials in `docker-compose.yml`
(`olive`/`olive`, `olive`/`olive-secret`) are local-development-only
defaults matching `.env.example`'s `DATABASE_URL` — they are never meant
to protect anything and must never be reused for a real deployment. All
three images are pinned to an explicit tag (`postgres:16-alpine`,
`versity/versitygw:v1.12.0`,
`axllent/mailpit:v1.30.6`), not `latest` — two self-hosters standing up
the stack months apart get the identical image either way, so a bug
report names a version that means the same thing to both of them.
Bumping any of the three is a deliberate edit to `docker-compose.yml`,
not something that happens silently on a routine `docker compose pull`.
`docker compose down -v` removes the Postgres data volume along with the
container; the sequence above rebuilds an empty database from the
committed migrations, which is the expected way to reset a local
environment, not a way to lose anything that matters.
**Why it is this way:** `organizations` carries a single row in an
ordinary deployment — Olive runs one institution per installation, not
many tenants sharing a database — which makes an `org_id` column on this
table, and on every table that follows it, look like unused weight the
first time someone reads the schema. It stays because every table an
institution owns carries an `org_id` foreign key
pointing back at this table's `id`, and adding that column after other
tables, indexes, and query and policy logic already exist would mean
rewriting all of it rather than including one column now. A single-row
table costs nothing at runtime; retrofitting a foreign key across an
entire schema, and every place that queries through it, is real, avoidable
work. Migrations are committed as plain SQL files, not generated on
demand, because the file a self-hoster runs against their production
database should be the exact one a maintainer reviewed and tested, not one
regenerated locally against whatever schema state happens to be checked
out.
**Wiki page this feeds:** Architecture-Overview.md

## Design system route and continuous integration

**Audience:** contributor
**Public surface:** the `/design-system` route
(`src/app/design-system/page.tsx`); `ThemeToggle` from
`src/components/olive/theme-toggle.tsx`; the Playwright suite
`e2e/design-system.spec.ts` and its config, `playwright.config.ts`; the
`test:e2e` script; the workflow at `.github/workflows/ci.yml`.
**What a reader must understand:** `/design-system` renders eight of the raw
brand palette's colours, every `Button` and `Badge` variant, every icon,
and both brand illustrations on one page — it is the living reference a
contributor checks a change against, not a demo that can drift out of sync
unnoticed. The colour strip is a sample, not an exhaustive list: `theme.css`'s
`:root` declares 60 colour-valued properties, and the semantic, pill,
note, video and chart tokens are on none of the eight swatches shown.
The other counts on this page — variants, icons, illustrations — are
each derived directly from their source and are exhaustive; the colour
strip is the one exception, so it should never be read as covering every
token. The icon gallery iterates
`ICON_NAMES` rather than a list maintained on the page, so it always reflects
the current icon map with no separate count to keep in sync. `ThemeToggle` is a client component that toggles the `dark` class on `<html>`
and keeps the choice in `localStorage` under `olive-theme`. A script in the
root layout's `<head>` (`THEME_SCRIPT`, `src/components/olive/theme.ts`) puts
the stored class back before the page paints. The choice belongs to one
browser, not to an account, and the system colour scheme is not read. The Playwright suite exercises the route in a real
Chromium browser against a real production build (`pnpm build && pnpm
start`, driven by `playwright.config.ts`'s `webServer`, not `pnpm dev`) and
runs an `@axe-core/playwright` scan against the page in both light and dark
mode. That scan is a gate, not a report: a violation fails the suite, and
the fix belongs in the page or the token layer, never in a narrowed axe
rule set or a scoped-out selector — weakening the check would make it
worse than having none, since it would still read as "accessibility
covered." It is also narrower than it looks, and that is worth knowing
before leaning on it: axe's `color-contrast` rule evaluates _text_
against its background and nothing else. Focus indicators, control
borders, icon-only affordances — everything WCAG 1.4.11 covers at
3:1 — pass through it untouched whatever colour they are: `--ring`'s own
1.31:1 light / 2.37:1 dark, or a neutral `Button` boundary without
`--input-border` at 1.00:1, would each pass an axe scan for the same
reason, since `color-contrast` never evaluates either one.
`src/app/theme.contrast.test.ts` is the
check for that half: it parses `theme.css`, recomputes the WCAG
relative-luminance ratio for every foreground/background token pair in
both themes, and asserts 4.5:1 for text pairs and 3:1 for the focus
indicator and `--input-border`. Adding a token pair without adding it
there leaves it unchecked by anything. The GitHub Actions workflow in `.github/workflows/ci.yml` runs
`typecheck`, `lint`, `format`, the unit suite, a database migration against
a Postgres service container, and this same Playwright suite, on Node 24 and
pnpm 10 to match local development exactly. `format` is `prettier --check`,
not `--write`: CI reports a formatting drift rather than silently repairing
one, so the fix lands in the branch it came from.
**How to use it:** Run `pnpm dev` and open `/design-system` to check a
token, primitive, icon, or illustration change by eye, in both themes,
before opening a pull request. Run `pnpm test:e2e` to run the same checks
Playwright and CI run, against a real production build; this is
noticeably slower than the unit suite because it builds and boots the
application first, which is the point — it is the only suite that catches
what only exists once the app is actually running. Adding a 51st icon to
the map in `icon.tsx` needs no change on this page or in the gallery
count assertion in the e2e suite; both derive from `ICON_NAMES`.
**Gotchas:** `tsconfig.json` excludes the `e2e/` directory from the
application's TypeScript project, since Playwright's test types and the
app's own strict compiler settings are two different concerns; this is
why `e2e/design-system.spec.ts` can import `@playwright/test` without
appearing in `pnpm typecheck`'s output. Scanning for contrast immediately
after the `dark` class toggle risks a false-positive violation on any
`Button` variant: `Button`'s variants transition `background-color` over
150ms, and toggling the `dark` class starts that transition, so a scan
that runs immediately after the click can catch an in-flight animation
frame — a colour partway between the light and dark token values —
rather than the settled one. Neither a suppressed axe rule nor a sleep
before scanning is the answer: a fixed delay only makes the race less
likely, since nothing guarantees the transition finishes inside any
particular number of milliseconds on a loaded CI runner. The test
instead injects a stylesheet (`page.addStyleTag`) setting
`transition-duration` and `animation-duration` to `0s` on
`*, *::before, *::after`, so there is no interpolation to catch
regardless of machine speed, and it asserts nothing about any particular
resting colour. The ordering is what makes this work, and it is easy to
undo by accident: the stylesheet goes in _before_ the click that changes
`background-color`, because changing a transition's duration after it
has already started does not affect the transition already in flight —
injected after the click, the stylesheet would silently stop preventing
the race it exists to prevent. At rest, both variants clear WCAG AA
by a wide margin. `webServer.reuseExistingServer`
is `!process.env.CI`, so a server left running from a previous local test
run is reused locally (faster iteration) but CI always builds and boots a
fresh one, since GitHub Actions sets `CI=true` for every job automatically.
The workflow's `env` block supplies `DATABASE_URL` and `APP_URL`, which
`src/lib/env.ts` requires, `AUTH_SECRET`, which `playwright.config.ts` also
sets for the servers it starts, and a complete SMTP configuration, because a
missing or partial one fails at startup with a validation error naming the
variable, not a generic crash.
**Why it is this way:** Unit tests verify tokens, primitives, icons, and
illustrations against isolated values, not rendered together in a real
browser, all at once. A page that composes all of it is what turns "the pieces are each
correct" into "the system is correct," and running that page's checks in
CI on every change is what keeps it from silently drifting true only at
the moment it was written. Testing against a production build rather than
the dev server is deliberate for the same reason: the dev server's fast
refresh and unminified output can behave differently from what a
self-hoster actually deploys, so a check that passes against `pnpm dev`
but not `pnpm build` would be a false signal. Node 24 and pnpm 10 are
pinned in CI to match local development exactly, rather than floating to
whatever is newest, so a failure is reproducible on a contributor's own
machine instead of being an artifact of version skew between the two
environments.
**Wiki page this feeds:** Design-System.md

## Documentation system and wiki sync

**Audience:** contributor, maintainer
**Public surface:** `docs/docs.test.ts`; `docs/adr/`; `docs/wiki/`;
`docs/README.md`; `.github/workflows/publish-wiki.yml`
**What a reader must understand:** Documentation here is three things, not
one, and each has a different job. `docs/notes/` is raw material — one
entry per area, appended as it is built, read by contributors and by
`docs/docs.test.ts`. `docs/adr/` is a permanent record of _why_ — one file
per real architectural decision, append-only; a changed decision gets a
new ADR that supersedes the old one rather than an edit to the original.
`docs/wiki/` is the public _how_, written for someone who has never seen
the repository, and it is the only one of the three that is actually
published anywhere: `.github/workflows/publish-wiki.yml` mirrors
`docs/wiki/*.md` into the repository's GitHub wiki on every push to `main`
that touches those files.
**How to use it:** Add a notes entry, titled by subject, as you build an
area — not after, since the reasoning is easiest to write down while it is
still fresh. When a decision has a real rejected alternative, not just an
implementation detail, record it as a new file under `docs/adr/`. Wiki
pages are written later, consolidated from the accumulated notes once a
related set of areas is in place, rather than drafted alongside every
individual change — see `docs/README.md` for why.
**Gotchas:** A GitHub wiki has no git repository until at least one page
has been created through the repository's web UI — an empty wiki is not a
clonable repository, and no workflow can create that first page on its
own. Until that one manual step has happened, the `git clone` in
`publish-wiki.yml` gets `repository not found`, and the job logs a warning and
succeeds without publishing. After it, every subsequent push to `main` that
touches `docs/wiki/` syncs automatically. Wiki filenames follow GitHub's own flat convention — no
directories, no spaces, hyphens instead of them (`Getting-Started.md`, not
`Getting Started.md` or `guides/getting-started.md`), because the wiki's
own git repository has no concept of a nested page. `docs/docs.test.ts`
checks that every wiki page is linked from `_Sidebar.md` and that no wiki
filename contains whitespace, so a page that is unreachable from
navigation, or misnamed, fails the same suite as a missing rationale
field.
**Why it is this way:** Documentation rots silently — nothing fails at
build time when a doc drifts from the code it describes, so nothing
catches it unless something is actually checking. Testing the notes'
structure — every area covered, every entry giving its rationale, every
wiki page reachable from the sidebar — turns "keep the docs current" into
a gate a pull request can fail, the same way a missing test would. Notes
and wiki pages are kept separate rather than writing the wiki inline with
each change, because the two are organized around different things: notes
are organized around what was built and when, which is exactly backwards
for a reader who has never seen the code and wants "how do I run this,"
not "here is the order these pieces arrived in."
**Wiki page this feeds:** none — this entry documents the documentation
system itself; its content lives in `docs/README.md`, not the public
wiki.
