# Design System

Olive's visual language is token-driven. `src/app/theme.css` is the one place
a colour is defined, and the one place a radius or shadow *value* is defined.
Tailwind picks them up through the `@theme inline` block in
`src/app/globals.css`, and the shadcn/ui primitives under
`src/components/ui/` read them through their semantic names — so they render
as Olive without being forked.

Token-driven is not token-only, and the three exceptions are worth knowing
before you go looking for a token that is not there:

- **A radius the ladder has no rung for** is written as an arbitrary value
  rather than rounded to the nearest step: `rounded-[14px]` on the quick-add
  button, the continue strip and the course list row, `rounded-l-[14px]` on
  the sidebar rail's active tab, and `rounded-[3px]` on the video seek rail.
  See [the radius ladder](#the-radius-ladder) for why
  matching the number beats matching the name.
- **A one-pixel ring drawn as a shadow** — `shadow-[0_0_0_1px_var(--border)]`
  and its four siblings — carries its geometry in the class and reads its
  colour from a token. Every colour inside a `shadow-[…]` here resolves
  through `var(…)`; `src/app/theme.test.ts` fails the build on any colour
  literal written into a Tailwind arbitrary value, whatever utility carries
  it.
- **Tailwind's own `white` and `black`**, in `Sheet`'s overlay scrim
  (upstream shadcn's `bg-black/50`) and in `video-stage.tsx`'s controls. That
  component paints its own screen, which is dark in both themes, so its
  hairlines and translucent fills are not app colours with a semantic name to
  reach for. The contrast consequences of that are measured — see
  [what the contrast suite guarantees](#what-the-contrast-suite-guarantees-and-what-it-does-not).

Browse it live at `/design-system`: eight colours from the raw brand palette,
every `Button` and `Badge` variant (six and eight), one working example of
each of the fourteen component families in `src/components/ui/`, all 50
icons, and both brand illustrations, in either theme.

The colour strip there is a sample of the palette, not the token list.
`theme.css`'s `:root` declares 57 colour-valued custom properties; the eight
on the page are brand and accent values, and every semantic, pill, note,
video and chart token — along with `--olive-2`, `--accent-yellow-2`,
`--accent-orange`, `--accent-blue-deep` and `--accent-purple` — is defined
only in `theme.css`. Read that file for the full set.

## The short version

If you are about to add a component, these are the eight rules that will
bite you. Each has a section below with the reasoning and the measured
figures.

1. **Never write a colour value into a class.** Use a token, or add one.
   `src/app/theme.test.ts` fails the build on a hex or an `rgb()`/`rgba()`
   inside any Tailwind arbitrary value — `bg-[#…]` and
   `shadow-[…rgba(…)…]` alike, since both have shipped here once. The
   `white`/`black` exceptions above are on the record, not a precedent.
2. **Text takes an ink tier; fills take a fill token.** `--primary` is a
   fill. Primary-coloured *text* is `--primary-strong`.
3. **De-emphasis comes from the surface, never from opacity.** No component
   in this repository fades text to make it recede.
4. **Match a radius by its pixel value, not by its name.** This app's radius
   ladder and the source design's are offset from each other.
5. **A control boundary is `--input-border`; a decorative hairline is
   `--border`.** They are different values on purpose.
6. **Do not add a `focus-visible:` ring.** The audited one in `globals.css`
   already covers every focusable element.
7. **`data-slot` belongs on primitives in `src/components/ui/` only.**
   Composites under `src/components/olive/` carry none.
8. **Icons come from `@/components/olive/icon`**, never from `lucide-react`
   directly.

## Surfaces and ink tiers

Three surfaces carry content: `--background` (the page), `--card` (a raised
panel), and `--muted` (a receded panel, and the content canvas itself). Three
ink tiers can carry text on them, in descending emphasis: `--foreground`,
`--muted-foreground`, `--muted-foreground-subtle`.

Every ratio below is recomputed from `theme.css` with the same
relative-luminance arithmetic `src/app/theme.contrast.test.ts` runs, light
theme first, dark theme second.

| Text token | on `--background` | on `--card` | on `--muted` |
|---|---|---|---|
| `--foreground` | 16.85 / 15.69 | 16.85 / 14.47 | 15.83 / 13.55 |
| `--muted-foreground` | 7.04 / 7.30 | 7.04 / 6.73 | 6.61 / 6.30 |
| `--muted-foreground-subtle` | 4.86 / 5.46 | 4.86 / 5.04 | 4.56 / 4.72 |
| `--primary` *(as text)* | 4.59 / 9.63 | 4.59 / 8.88 | **4.31** / 8.32 |
| `--primary-strong` | 6.56 / 11.56 | 6.56 / 10.66 | 6.16 / 9.99 |

`--primary` is the one that fails: as text on `--muted` it is 4.31:1, under
AA's 4.5:1 floor for normal text. It is a **fill** token — a button
background, a progress indicator, a focus outline — and primary-coloured
text uses `--primary-strong` instead. `--primary-strong` deliberately holds
the same value as `--primary-hover` while staying a separate token: one is
an interaction state, the other a text colour, and a future change to either
must not silently move the other.

The third tier exists because the source design's own faint ink (`#8F90A6`)
is 3.13:1 on white, and it is the colour of the inactive navigation labels
and the search placeholder — both normal-size text needing 4.5:1. Rather
than darkening it at each call site, `--muted-foreground-subtle` replaces it
with a token that cannot be misused.

**What is actually asserted is narrower than what is measured.** Six of the
nine tier-by-surface combinations are pinned by the suite:
`--foreground` against `--background` and `--card`; `--muted-foreground`
against `--muted`; and `--muted-foreground-subtle` against all three,
because it alone of the three tiers appears in `SURFACE_SAFE_TEXT`. The
other three cells pass today and nothing would notice if they stopped.
Adding a text colour without adding it to `SURFACE_SAFE_TEXT` means it is
unmeasured, not that it is safe.

## Pill pairs

Four colour pairs exist only to be a pill: a background token and its own
foreground token, used together and never apart.

| Pair | Ratio |
|---|---|
| `--pill-dark-foreground` on `--pill-dark` | 7.04:1 |
| `--pill-grey-foreground` on `--pill-grey` | 12.53:1 |
| `--pill-blue-foreground` on `--pill-blue` | 7.85:1 |
| `--pill-yellow-foreground` on `--pill-yellow` | 10.98:1 |

Each figure holds in both themes, because `.dark` does not redefine any of
the eight tokens. That is not an oversight — it is the property that makes
them usable. A pill is its own background: it is not layered over `--card`,
so nothing behind it changes when the theme does, and its contrast is
self-contained. A translucent fill has no such guarantee, and this codebase
has already been bitten by one. A current unit's node on the course journey
was first built as `--accent-yellow` at 15% opacity over `--card`. In the
light theme that composites to `rgb(255,247,223)` with `--accent-navy` on it
at 15.90:1 — comfortably safe. `.dark` redefines `--card` to `#171A21`, the
same composite lands on `rgb(58,52,35)`, and the same navy measures 1.37:1.
The numeral was unreadable, and no amount of light-theme arithmetic could
have seen it. The node now fills solid with the `--pill-yellow` pair.

Reach for these through `Badge`: four of its variants — `dark`, `grey`,
`blue`, `yellow` — are exactly these four pairs. Never assemble a pill from a
raw palette value plus an ad-hoc text colour.

`--pill-blue` reuses the design's deeper blue (`--accent-blue-deep`,
`#0050A3`) rather than `--accent-blue` (`#3E7BFA`), which is 3.88:1 against
white and stays reserved for non-text use.

## Fills and borders that cannot carry text

The raw brand palette in `:root` is transcribed verbatim from the design
handoff, and several of its values fail AA outright once text sits on them.
They are for fills, rails, dots and icons that carry no text. Each has a
text-safe counterpart to substitute:

| Raw token | As text | Use instead |
|---|---|---|
| `--olive` (`#51B688`) | 2.50:1 on white | `--primary` to fill under white; `--primary-strong` for text |
| `--olive-mint` (`#8EDAB7`) | 1.63:1 under white | `--secondary` with `--secondary-foreground` (10.32:1 on the mint) |
| `--accent-yellow` (`#FFC82C`) | 1.55:1 on `--card` | the `--pill-yellow` pair |
| `--accent-yellow-2` (`#F0C419`) | 1.66:1 on white | the `--pill-yellow` pair |
| `--accent-red` (`#E73D3E`) | 4.09:1 under white | `--destructive` with `--destructive-foreground` |

A sub-3:1 fill is defensible only when it is not the sole carrier of the
information. The clearest case is the navigation rail's active icon, which
is `--accent-yellow` at 1.55:1 against `--card` and stays that way
deliberately. WCAG 1.4.11's non-text threshold applies to information a
user must perceive; the rail carries the active state four independent ways
— an overhanging white tab, a navy label colour, `aria-current="page"`, and
the icon colour — so the colour is never the only signal. When a redundant
signal is removed the colour has to stand on its own again: the compact
bottom bar has neither the tab nor the navy label, so its active item is
`text-primary-strong` (6.56:1 on `--card`) rather than the rail's yellow.

Nothing anywhere in this codebase declares a `dark:` utility variant. Every
component resolves in both themes either through a semantic token `.dark`
redefines or through a brand-fixed pair like the pills above. Keep it that
way — a `dark:` override is a second place for a colour decision to live.

## De-emphasis comes from the surface

The source design fades things to make them recede. This codebase does not,
anywhere, and the substitution is always the same one: **change the surface,
not the transparency.**

The design's activity feed fades its two trailing rows to 0.45 and 0.25
opacity so the list reads as continuing past the edge of the card. Measured
against this repository's tokens over `--card`:

| Text token | at 0.45 | at 0.25 |
|---|---|---|
| `--foreground` | 2.84:1 | 1.70:1 |
| `--muted-foreground-subtle` | 1.83:1 | 1.38:1 |

All four are far under 4.5:1, and there is no opacity value that rescues the
faintest of them: `--muted-foreground-subtle` is already 4.86:1 at full
strength on `--card`, so it drops under AA below 97% opacity — which is not
a de-emphasis, it is a rounding error. `ActivityFeed` renders every row at
full strength and moves the fade onto a decorative element instead: a
`data-fade` block that is `aria-hidden="true"`, holds no text, and follows
the list rather than overlapping it.

The dashboard's receded lesson cards are the same fix from the other
direction. The design's dimmed card sets `opacity: .7` over a `#ECEDF1`
background, which puts its lesson title at 3.08:1. `LessonCard`'s `receded`
variant drops the transparency entirely and changes the surface: the same
ink on `bg-muted` measures 6.61:1. `#ECEDF1` itself has no token, and
`--muted` (`#F6F8FA`) is close in intent and already audited.

Two component suites enforce this by walking the entire rendered tree for
any class matching `opacity-`. Read the class list with
`getAttribute('class')`, not `.className`: on an SVG element `.className` is
an `SVGAnimatedString` whose `toString()` is the literal text
`"[object SVGAnimatedString]"`, so a check built on it silently never
inspects an icon.

## Control boundaries and focus

`--input-border` is the edge of an interactive control — an `Input`'s
border, a `Switch`'s unchecked track. It clears WCAG 1.4.11's 3:1 non-text
floor against all three surfaces in both themes (3.49:1 on `--card` in
light, 3.76:1 in dark), and the suite asserts every one of those six
combinations. `--border` is a decorative hairline between two surfaces — a
table row separator, an accordion divider — and has no threshold to clear.
Keeping them two tokens is the whole point; do not reach for `--border` on a
control.

`--input` aliases `--input-border` so that any upstream shadcn component
styled with `border-input` inherits the 3:1 guarantee without knowing about
it. The suite asserts the alias itself, because reverting it to `--border`
(1.27:1 on white) would undo that everywhere at once and no ratio assertion
would notice.

One consequence is visible: upstream shadcn's `Switch` uses `--input` as the
*fill* of its unchecked track, not as a border. Because our `--input` is a
mid-grey rather than a pale hairline, the track reads darker than the
shadcn documentation will lead you to expect. That is deliberate — a track
is a control boundary in its own right and needs the same 3:1.

Focus is handled once, in `globals.css`:

```css
:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
  box-shadow: 0 0 0 5px var(--ring);
}
```

The visible indicator is the opaque outline. `--ring` is translucent
(1.31:1 composited on white) and only decorates a ring that already passes;
the suite asserts that it never *becomes* the outline colour. `outline`
rather than `box-shadow` alone, because box-shadow is not painted in
forced-colors mode — there is a `@media (forced-colors: active)` fallback,
and the suite asserts that too.

**Do not add a `focus-visible:` utility to a component.** Tailwind's
utilities layer resolves after this project's `@layer base`, so a
component-local `focus-visible:outline-*` beats the base rule rather than
losing to it. That has already happened once here: a component's own
`focus-visible:outline-ring` swapped an audited 4.6:1 outline for `--ring`'s
1.31:1, and nothing caught it until a human read the diff.

The single exception, and the shape any future one must take: a component
that paints its own opaque surface owns its own ring against that surface,
because the page-level rule was never measured for it and cannot be.
`video-stage.tsx` paints a `--video-scrim` transport bar, where `--primary`
measures only 2.89:1 in the light theme, so it scopes
`focus-visible:outline-video-scrim-foreground` to exactly its two focusable
controls (13.28:1 light, 10.53:1 dark). The Tailwind utility sets only
`outline-color`; the width, style and offset still come from the base rule,
so the ring keeps its shape everywhere. The suite reads that override class
out of the component's own source, so changing its colour, dropping it, or
letting the two controls drift apart fails the build.

## The radius ladder

This app derives its whole ladder from `--radius` (1.25rem), the way shadcn
does, so it stays monotonic. The source design has its own ladder, and the
two are offset from each other. **Matching a radius by token name is wrong;
matching by pixel value is right.**

| Pixels | This app | The source design |
|---|---|---|
| 6 | — | `--r-xs` |
| 8 | `rounded-xs` | — |
| 10 | — | `--r-sm` |
| 12 | `rounded-sm` | `--r-md` |
| 16 | `rounded-md` | `--r-lg` |
| 20 | `rounded-lg` | `--r-xl` |
| 24 | `rounded-xl` | `--r-2xl` |
| 28 | `rounded-2xl` | — |
| 32 | `rounded-3xl` | — |
| 40 | `rounded-4xl` | — |

From `--r-md` upward, each of the design's steps carries the name one rung
*lower* here. So a design element on `var(--r-lg)` is 16px, which is
`rounded-md` — reading across by name and writing `rounded-lg` renders 20px,
a quarter too round. Several values were wrong exactly that way before
anyone measured them, in components whose tests assert structure and text
and therefore cannot see a computed style at all.

Values with no rung on this ladder are written as arbitrary values rather
than rounded to the nearest step: `rounded-[14px]` on the quick-add button,
the continue strip and the course list row, and `rounded-l-[14px]` on the
sidebar rail's active tab — all of which the design specifies as a literal
14px — and `rounded-[3px]` on the video seek rail.

The reliable way to check one is to read `getComputedStyle(el)
.borderTopLeftRadius` in a real browser against the design's own value, not
to compare class names. `e2e/geometry.spec.ts` does exactly that for the ten
radius and padding values that have been wrong here — jsdom applies no
stylesheet, so a component test cannot see geometry at all, which is how
every one of them shipped past a green suite.

## The `data-slot` convention

Every exported component in `src/components/ui/` carries a `data-slot`
attribute whose value is its own name in kebab-case: `AvatarFallback` has
`data-slot="avatar-fallback"`, `Tabs` has `data-slot="tabs"`. It is
upstream shadcn's convention, kept intact so a selector written against
shadcn documentation works here.

The convention stops at that directory. Composites under
`src/components/olive/` — `LessonCard`, `CourseJourney`, `ActivityFeed`,
`VideoStage` and the rest — carry none.

`src/components/ui/data-slot-convention.test.ts` guards it by reading source
rather than rendering: several of these primitives need a Radix provider, a
portal target, or specific props just to mount, and for a plain string
literal a text check is both cheaper and just as reliable.

Two ways it has been fooled, both now closed, and both worth knowing before
you write a guard of your own:

- A looser first version only asked whether *any* `data-slot=` appeared
  inside a component's declaration. It kept passing after
  `data-slot="switch"` was deleted from `Switch`'s root, because the nested,
  unexported `switch-thumb` slot satisfied it. Matching the exact expected
  value, closing quote included, fixes that.
- A version that discovered exports only from trailing `export { … }` blocks
  found nothing at all in a file using inline `export const X = …` — and a
  file contributing zero findings is indistinguishable from a clean one. A
  separate test now fails loudly on any file from which no exported
  component is discovered.

One component is exempt. `Toaster` wraps `sonner`'s own `Toaster`, whose
props type destructures a closed set with no rest-spread onto its root
element: a `data-slot` passed in would compile and never reach the DOM,
which is worse than carrying none — a selector written against it would
compile and then never match anything. A genuinely component-less file added
to this directory needs a named exemption in the same place, not a silent
pass.

## What the contrast suite guarantees, and what it does not

`src/app/theme.contrast.test.ts` parses `theme.css`, resolves each token per
theme (following `var()` aliases and applying `.dark`'s overrides), and
recomputes every ratio from the WCAG relative-luminance definition. It fails
the build when a pair drops below its threshold. It covers:

- text pairs at 4.5:1, in both themes — the semantic foreground/background
  pairs, the four pill pairs, the video scrim, the notes-panel surfaces;
- the `SURFACE_SAFE_TEXT` tokens at 4.5:1 against all three app surfaces;
- `--input-border` and the focus indicator at 3:1 against all three surfaces;
- the video seek rail's fill and thumb at 3:1 against the bar they sit on;
- composited surfaces — an opaque token painted at less than full alpha over
  a named backdrop;
- its own arithmetic, including that it refuses to guess when a background is
  translucent or a colour notation is unparseable.

**It does not cover non-text contrast in general, and neither does anything
else in this repository.** That is the gap worth understanding before you
trust a green build:

- **Axe's `color-contrast` rule evaluates text only.** Every accessibility
  scan in `e2e/` runs `@axe-core/playwright` — the design-system page, the
  three persona shells at two widths in both themes (twelve scans), and the
  four learner screens at two widths in both themes (sixteen more). Not one
  of them checks a focus indicator, a control boundary, or a state
  indicator. WCAG 1.4.11 passes straight through a browser scan whatever
  colour those are. That gap is the entire reason the unit-level suite
  exists.
- **It measures the pairs someone listed.** A new token, or an existing
  token used in a new place, is unmeasured until it is added to
  `TEXT_PAIRS`, `SURFACE_SAFE_TEXT` or `COMPOSITE_PAIRS`. The header's search
  field once carried `border-transparent`, overriding `Input`'s own audited
  border and leaving `--muted` against `--card` — 1.06:1 light, 1.07:1 dark
  — as the only edge the control had. The suite was green throughout: it
  asserts that `--input-border` clears 3:1, and nothing forced that call
  site to use it.
- **It measures tokens, not what paints.** A browser scan sees a composited
  colour that arithmetic over token values never reaches. Setting the
  activity feed's body text to `text-muted-foreground-subtle opacity-25`
  failed four dashboard scans immediately, with axe reporting the real
  composited ratio in each theme; the token suite would not have moved. The
  two are complements, not substitutes.

Where the two meet, bind the assertion to the source. `COMPOSITE_PAIRS`
reads the alpha out of the component that paints it rather than restating
it — a hardcoded alpha measures a surface nobody renders. That was not
hypothetical: with the alpha written as a literal, reverting
`dropdown-menu.tsx`'s destructive focus fill to `bg-destructive/10` — a real
4.28:1 AA failure — left the suite entirely green.

One shortfall is on the record rather than fixed, and is documented here so
it is not rediscovered as a surprise: the video seek rail's resting track
(`bg-white/15` over `--video-scrim`) measures 1.60:1 light and 1.57:1 dark
against the bar behind it. It is left unasserted because the track alone
does not identify the control or its state — the olive fill (5.31:1 /
4.21:1) and the white-ringed yellow thumb (8.57:1 / 6.80:1) both do, both
clear 3:1, and the rail is bracketed by its elapsed and total time labels at
full AA. Revisit the figure if that composition changes.

## Components

Fourteen primitive families live in `src/components/ui/`: `Accordion`,
`Avatar`, `Badge`, `Button`, `Card`, `DropdownMenu`, `Input`, `Progress`,
`Sheet`, `Skeleton`, `Switch`, `Table`, `Tabs`, and the `Toaster`/`toast`
pair. Each was hand-adapted from the shadcn reference source — so the
project's pinned dependency versions and `components.json` conventions stay
intact — rather than generated by the shadcn CLI, and each was re-themed
off the CLI's defaults onto the tokens above.

`Button` has six variants, each a distinct emphasis level rather than an
interchangeable skin: `olive` (primary call to action), `mint` (secondary,
paired beside an `olive` action), `default` (neutral, filled), `outline`
(neutral, bordered), `ghost` (lowest emphasis, e.g. "Cancel"), and
`destructive` (irreversible actions).

`Badge` has eight variants, one per pill colour in the source design. That is
more than the four dedicated `--pill-*` pairs above, because only `dark`,
`grey`, `blue` and `yellow` use those; `green`, `red` and `mint` reuse the
`--primary`, `--destructive` and `--secondary` pairs, and `default` is plain
`--foreground` on `--muted`. Read them conventionally as status: `green`
complete, `red` error or overdue, `yellow` pending, `blue` informational,
`mint` a lighter positive state, `dark` and `grey` neutral, `default` no
status meaning.

```tsx
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'

<Button variant="olive">Start lesson</Button>
<Badge variant="green">Completed</Badge>
<Card>
  <CardHeader><CardTitle level={2}>Lesson 5</CardTitle></CardHeader>
  <CardContent>…</CardContent>
</Card>
```

`CardTitle` renders an `<h3>` unless you pass `level`. Which level is right
depends on where the card sits in the page's outline, not on the component:
a card in the first tier under a page's `<h1>` needs `level={2}`, or the
document skips a heading level and fails axe's `heading-order` rule.

Radix supplies some headings you do not control. `AccordionTrigger` wraps
every trigger in an `AccordionHeader`, which Radix renders as an `<h3>`
unconditionally. A list of accordion rows sitting directly under an `<h1>`
therefore needs something real at level 2 between them — the course list
page carries an `sr-only` `<h2>` for exactly that reason.

## Icons

```tsx
import { Icon } from '@/components/olive/icon'

<Icon name="graduate" />                        // 20px, stroke 1.8 — Olive's defaults
<Icon name="bell" aria-label="Notifications" />  // labelled, role="img"
```

`lucide-react` defaults to 24px at stroke 2; the wrapper corrects both, once,
so no call site carries its own size/stroke pair to keep in sync with the
other 49. An icon with no accessible name renders `aria-hidden="true"`;
naming it with `aria-label` drops that and adds `role="img"` instead.

## Illustrations

`CourseSummit` and `CourseStart`, from
`src/components/olive/illustrations/`, are brand assets, not icons —
multi-colour SVGs marking the two ends of the course-journey track, where
they render at 48px and 50px; on `/design-system` they render at their own
88px and 100px defaults. They are the only hand-authored SVGs in the repository
and deliberately sit outside the icon layer; adding a third is a decision,
not a continuation of a pattern.
