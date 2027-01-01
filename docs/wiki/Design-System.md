# Design System

Olive's visual language is token-driven. `src/app/theme.css` is the one place
a colour is defined, and the one place a radius or shadow _value_ is defined.
Tailwind picks them up through the `@theme inline` block in
`src/app/globals.css`, and the shadcn/ui primitives under
`src/components/ui/` read them through their semantic names — so they render
as Olive without being forked.

`DESIGN.md` in the repository root is the short form of this page, for coding
agents and design tools as much as for people: the token values, and the rules
for using them and for writing the words on a screen. This page has the reasons
and the measurements.

Token-driven is not token-only, and the three exceptions are worth knowing
before you go looking for a token that is not there:

- **A radius the ladder has no rung for** is written as an arbitrary value
  rather than rounded to the nearest step: `rounded-[14px]` on the quick-add
  button, the continue strip and the course list row, `rounded-s-[14px]` on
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
fourteen of `src/components/ui/`'s fifteen component families — `Calendar`
is the exception, composed directly into the planner screen rather than
shown here — every icon, and both brand illustrations, in either theme.

The colour strip there is a sample of the palette, not the token list.
`theme.css`'s `:root` declares 69 custom properties in total, most of them
colour; the eight on the page are brand and accent values, and every
semantic, pill, note, video and chart token — along with `--olive-2`,
`--accent-yellow-2`, `--accent-orange`, `--accent-blue-deep` and
`--accent-purple` — is defined only in `theme.css`. Read that file for the
full set.

## The short version

If you are about to add a component, these are the nine rules that will
bite you. Each has a section below with the reasoning and the measured
figures.

1. **Never write a colour value into a class.** Use a token, or add one.
   `src/app/theme.test.ts` fails the build on a hex or an `rgb()`/`rgba()`
   inside any Tailwind arbitrary value — `bg-[#…]` and
   `shadow-[…rgba(…)…]` alike, since both have shipped here once. The
   `white`/`black` exceptions above are on the record, not a precedent.
2. **Text takes an ink tier; fills take a fill token.** `--primary` is a
   fill. Primary-coloured _text_ is `--primary-strong`.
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
9. **Write start and end, never left and right.** `pnpm lint` fails on `pl-4` and
   asks for `ps-4`.

## Surfaces and ink tiers

Three surfaces carry content: `--background` (the page), `--card` (a raised
panel), and `--muted` (a receded panel, and the content canvas itself). Three
ink tiers can carry text on them, in descending emphasis: `--foreground`,
`--muted-foreground`, `--muted-foreground-subtle`.

Every ratio below is recomputed from `theme.css` with the same
relative-luminance arithmetic `src/app/theme.contrast.test.ts` runs, light
theme first, dark theme second.

| Text token                  | on `--background` | on `--card`   | on `--muted`    |
| --------------------------- | ----------------- | ------------- | --------------- |
| `--foreground`              | 16.85 / 15.69     | 16.85 / 14.47 | 15.83 / 13.55   |
| `--muted-foreground`        | 7.04 / 7.30       | 7.04 / 6.73   | 6.61 / 6.30     |
| `--muted-foreground-subtle` | 4.86 / 5.46       | 4.86 / 5.04   | 4.56 / 4.72     |
| `--primary` _(as text)_     | 4.59 / 9.63       | 4.59 / 8.88   | **4.31** / 8.32 |
| `--primary-strong`          | 6.56 / 11.56      | 6.56 / 10.66  | 6.16 / 9.99     |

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

| Pair                                          | Ratio   |
| --------------------------------------------- | ------- |
| `--pill-dark-foreground` on `--pill-dark`     | 7.04:1  |
| `--pill-grey-foreground` on `--pill-grey`     | 12.53:1 |
| `--pill-blue-foreground` on `--pill-blue`     | 7.85:1  |
| `--pill-yellow-foreground` on `--pill-yellow` | 10.98:1 |

Each figure holds in both themes, because `.dark` does not redefine any of
the eight tokens. That is not an oversight — it is the property that makes
them usable. A pill is its own background: it is not layered over `--card`,
so nothing behind it changes when the theme does, and its contrast is
self-contained. A translucent fill has no such guarantee — its rendered
result depends on whatever sits behind it, and a token like `--card` that
`.dark` redefines can move that backdrop without the arithmetic noticing.
The course journey's current-unit node shows the failure concretely: at
`--accent-yellow` painted at 15% opacity over `--card`, the light theme
composites to `rgb(255,247,223)` with `--accent-navy` on it at 15.90:1 —
comfortably safe — but `.dark` redefines `--card` to `#171A21`, where the
same composite lands on `rgb(58,52,35)` and the same navy measures 1.37:1:
the numeral is unreadable, and no amount of light-theme arithmetic sees it
coming. The node fills solid with the `--pill-yellow` pair instead, a
brand-fixed pair whose contrast is self-contained the same way a pill's is.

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

| Raw token                       | As text            | Use instead                                                       |
| ------------------------------- | ------------------ | ----------------------------------------------------------------- |
| `--olive` (`#51B688`)           | 2.50:1 on white    | `--primary` to fill under white; `--primary-strong` for text      |
| `--olive-mint` (`#8EDAB7`)      | 1.63:1 under white | `--secondary` with `--secondary-foreground` (10.32:1 on the mint) |
| `--accent-yellow` (`#FFC82C`)   | 1.55:1 on `--card` | the `--pill-yellow` pair                                          |
| `--accent-yellow-2` (`#F0C419`) | 1.66:1 on white    | the `--pill-yellow` pair                                          |
| `--accent-red` (`#E73D3E`)      | 4.09:1 under white | `--destructive` with `--destructive-foreground`                   |

A sub-3:1 fill is defensible only when it is not the sole carrier of the
information. The clearest case is the navigation rail's active icon, which
is `--accent-yellow` at 1.55:1 against `--card` and stays that way
deliberately. WCAG 1.4.11's non-text threshold applies to information a
user must perceive; the rail carries the active state four independent ways
— an overhanging tab in `--card`, the label's own shift from
`--muted-foreground-subtle` to `--card-foreground`, `aria-current="page"`,
and the icon colour — so the colour is never the only signal. When a
redundant signal is removed the colour has to stand on its own again: the
compact bottom bar has neither the tab nor a label colour that changes, so
its active item is `text-primary-strong` (6.56:1 on `--card`) rather than
the rail's yellow.

Nothing anywhere in this codebase declares a `dark:` utility variant. Every
component resolves in both themes either through a semantic token `.dark`
redefines or through a brand-fixed pair like the pills above. Keep it that
way — a `dark:` override is a second place for a colour decision to live.

The theme is that `.dark` class on `<html>`. `ThemeToggle` switches it from the
foot of the navigation rail, from the compact bottom bar and from
`/design-system`, and the choice is kept in the browser's `localStorage`. The
root layout applies it before the page paints. A browser with no stored choice
gets the light theme.

## De-emphasis comes from the surface

The source design fades things to make them recede. This codebase does not,
anywhere, and the substitution is always the same one: **change the surface,
not the transparency.**

The design's activity feed fades its two trailing rows to 0.45 and 0.25
opacity so the list reads as continuing past the edge of the card. Measured
against this repository's tokens over `--card`:

| Text token                  | at 0.45 | at 0.25 |
| --------------------------- | ------- | ------- |
| `--foreground`              | 2.84:1  | 1.70:1  |
| `--muted-foreground-subtle` | 1.83:1  | 1.38:1  |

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
_fill_ of its unchecked track, not as a border. Because our `--input` is a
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
the suite asserts that it never _becomes_ the outline colour. `outline`
rather than `box-shadow` alone, because box-shadow is not painted in
forced-colors mode — there is a `@media (forced-colors: active)` fallback,
and the suite asserts that too.

**Do not add a `focus-visible:` utility to a component.** Tailwind's
utilities layer resolves after this project's `@layer base`, so a
component-local `focus-visible:outline-*` beats the base rule rather than
losing to it: a component's own `focus-visible:outline-ring` would swap the
audited 4.6:1 outline for `--ring`'s 1.31:1, and no automated check in this
repository would notice — the contrast suite measures token pairs, not which
outline rule wins the cascade at runtime.

The single exception, and the shape any future one must take: a component
that paints its own opaque surface owns its own ring against that surface,
because the page-level rule was never measured for it and cannot be.
`video-stage.tsx` paints a `--video-scrim` transport bar, where `--primary`
measures only 2.89:1 in the light theme, so it scopes
`focus-visible:outline-video-scrim-foreground` to exactly its own focusable
controls (13.28:1 light, 10.53:1 dark). The Tailwind utility sets only
`outline-color`; the width, style and offset still come from the base rule,
so the ring keeps its shape everywhere. The suite reads that override class
out of the component's own source, so changing its colour, dropping it, or
letting two controls drift apart fails the build.

## The radius ladder

This app derives its whole ladder from `--radius` (1.25rem), the way shadcn
does, so it stays monotonic. The source design has its own ladder, and the
two are offset from each other. **Matching a radius by token name is wrong;
matching by pixel value is right.**

| Pixels | This app      | The source design |
| ------ | ------------- | ----------------- |
| 6      | —             | `--r-xs`          |
| 8      | `rounded-xs`  | —                 |
| 10     | —             | `--r-sm`          |
| 12     | `rounded-sm`  | `--r-md`          |
| 16     | `rounded-md`  | `--r-lg`          |
| 20     | `rounded-lg`  | `--r-xl`          |
| 24     | `rounded-xl`  | `--r-2xl`         |
| 28     | `rounded-2xl` | —                 |
| 32     | `rounded-3xl` | —                 |
| 40     | `rounded-4xl` | —                 |

From `--r-md` upward, each of the design's steps carries the name one rung
_lower_ here. So a design element on `var(--r-lg)` is 16px, which is
`rounded-md` — reading across by name and writing `rounded-lg` renders 20px,
a quarter too round. A value can be wrong exactly that way without any test
noticing, in components whose tests assert structure and text and therefore
cannot see a computed style at all.

Values with no rung on this ladder are written as arbitrary values rather
than rounded to the nearest step: `rounded-[14px]` on the quick-add button,
the continue strip and the course list row, and `rounded-s-[14px]` on the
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

Two ways a guard like this can be fooled, both worth knowing before you write
one of your own:

- Checking only whether _any_ `data-slot=` appears inside a component's
  declaration is not enough: a nested, unexported child can carry its own
  slot value and satisfy that check even when the component's own root has
  none — `Switch`'s `Thumb`, for instance, carries `data-slot="switch-thumb"`
  regardless of what `Switch`'s own root carries. Matching the exact expected
  value, closing quote included, rules that out.
- Discovering exports only from a trailing `export { … }` block misses a
  component exported inline (`export const X = …`), and a file contributing
  zero findings is indistinguishable from a clean one. A separate test fails
  loudly on any file from which no exported component is discovered.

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
  scan in `e2e/` runs `@axe-core/playwright` — the design-system page in
  both themes, the three persona shells at two widths in both themes (twelve
  scans), the four learner screens at two widths in both themes (sixteen
  more), and the planner, gradebook and notifications screens at 1280px in
  both themes (twelve more: three planner views, two gradebook states, and
  the notifications list), and eight screens from right to left in
  both themes (thirty more: seven at two widths, and the gradebook at 1280px). Not one of them checks a focus indicator, a
  control boundary, or a state indicator. WCAG 1.4.11 passes straight through a browser scan whatever
  colour those are. That gap is the entire reason the unit-level suite
  exists.
- **It measures the pairs someone listed.** A new token, or an existing
  token used in a new place, is unmeasured until it is added to
  `TEXT_PAIRS`, `SURFACE_SAFE_TEXT` or `COMPOSITE_PAIRS`. If the header's
  search field carried `border-transparent`, overriding `Input`'s own
  audited border, the suite would stay green throughout: it asserts that
  `--input-border` clears 3:1, but nothing forces a given call site to use
  it, and the only edge such a field would have left — `--muted` against
  `--card`, 1.06:1 light, 1.07:1 dark — is never checked because no test
  reads that call site's actual class list.
- **It measures tokens, not what paints.** A browser scan sees a composited
  colour that arithmetic over token values never reaches. Setting the
  activity feed's body text to `text-muted-foreground-subtle opacity-25`
  fails all four dashboard scans, with axe reporting the real
  composited ratio in each theme; the token suite would not have moved. The
  two are complements, not substitutes.

Where the two meet, bind the assertion to the source. `COMPOSITE_PAIRS`
reads the alpha out of the component that paints it rather than restating
it as a literal: a hardcoded alpha measures a surface nobody renders, and
would stay green even if `dropdown-menu.tsx`'s destructive focus fill
reverted to `bg-destructive/10` — a real 4.28:1 AA failure the suite would
otherwise miss entirely.

One shortfall is on the record rather than fixed, and is documented here so
it is not rediscovered as a surprise: the video seek rail's resting track
(`bg-white/15` over `--video-scrim`) measures 1.60:1 light and 1.57:1 dark
against the bar behind it. It is left unasserted because the track alone
does not identify the control or its state — the olive fill (5.31:1 /
4.21:1) and the white-ringed yellow thumb (8.57:1 / 6.80:1) both do, both
clear 3:1, and the rail is bracketed by its elapsed and total time labels at
full AA. Revisit the figure if that composition changes.

## Right to left

The direction of a page comes from its institution's locale; the Interface Text
page says how. Everything on it is then the mirror image of the same page in English,
because nothing is laid out by left and right.

| Instead of                               | Write                                      |
| ---------------------------------------- | ------------------------------------------ |
| `ml-` `mr-` `pl-` `pr-`                  | `ms-` `me-` `ps-` `pe-`                    |
| `left-` `right-`                         | `start-` `end-`                            |
| `border-l` `border-r`                    | `border-s` `border-e`                      |
| `rounded-l` `rounded-r`                  | `rounded-s` `rounded-e`                    |
| `rounded-tl` `-tr` `-bl` `-br`           | `rounded-ss` `-se` `-es` `-ee`             |
| `text-left` `text-right`                 | `text-start` `text-end`                    |
| `slide-in-from-left` `slide-out-to-left` | `slide-in-from-start` `slide-out-to-start` |
| `left` `paddingLeft` in a `style`        | `insetInlineStart` `paddingInlineStart`    |

`olive/no-physical-direction`, in `eslint-rules/`, refuses the first column in
`src/app/` and `src/components/` and names the second. It reads every string, so it
finds a class in a constant or a `cva` variant too. One use of a side passes:
`data-[side=left]:`, which Radix writes on a menu to say where on the screen it
opened. A test in `src/app/theme.test.ts` keeps `globals.css` the same way.

Some things have no logical form, and carry a class for the other direction:

- **`translate-x-`.** `Switch` pairs `translate-x-5` with `-translate-x-5` under
  `rtl:`. `Progress` is turned over whole with `rtl:-scale-x-100`, which takes its
  animation with it.
- **Components that compute a side.** Radix and `sonner` place menus and toasts, and
  react-day-picker and Radix's tabs answer the arrow keys. `DirectionProvider` in the
  root layout tells them which way the page reads. Without it a menu inside an Arabic
  page is laid out from left to right.
- **Icons.** `Icon` turns over the names in `MIRRORED`. See [Icons](#icons).

The controls of a video stay from left to right, inside `dir="ltr"`. A recording is
played in one direction whatever language it is in, and the right arrow key goes on.

`e2e/right-to-left.spec.ts` opens the three shells, and the course, lesson, planner
and gradebook screens, in the `ar-XB` pseudo-locale at 1280px and 375px, except the
gradebook, which it opens at 1280px only. It turns each page round in the browser and
compares where every box is before and after, which finds anything that stayed behind.
It also fails on anything wider than the screen, on a control that something covers
from right to left and not from left to right, and on what axe finds in either theme.

## Panel and menu motion

`Sheet` and `DropdownMenu` move with the `animate-in` and `animate-out`
utilities and the `fade-`, `zoom-` and `slide-` classes beside them. Tailwind
does not define these: `src/app/globals.css` imports them from
[`tw-animate-css`](https://github.com/Wombosvideo/tw-animate-css). Without that
import the classes produce no CSS and both appear and vanish at once.

A sheet slides in from its edge over 500ms and out over 300ms, while the page
behind it fades. A menu fades and grows from 95% as it slides a few pixels away
from its trigger, and fades and shrinks as it closes. Radix keeps either one in
the page until its closing animation ends. `e2e/design-system.spec.ts` checks
both directions of each.

## Reduced motion

When the device asks for reduced motion, `src/app/globals.css` sets `animation`
and `transition` to `none` on every element and pseudo-element. A sheet, a menu
and an accordion section open and close at once, hover lifts jump into place, a
change of theme switches colours in one step, and the loading placeholder and
spinner stand still. The rule is `!important` in the base layer, so a utility
class cannot override it. Toasts are also stilled by Sonner's own stylesheet.

Because it removes animations rather than shortening them, no `animationend` or
`transitionend` event fires under it: code must not wait for one. Radix allows
for this and removes a closed sheet or menu straight away.
`e2e/design-system.spec.ts` opens and closes a sheet and a menu with reduced
motion emulated.

## Components

Fifteen primitive families live in `src/components/ui/`: `Accordion`,
`Avatar`, `Badge`, `Button`, `Calendar`, `Card`, `DropdownMenu`, `Input`,
`Progress`, `Sheet`, `Skeleton`, `Switch`, `Table`, `Tabs`, and the
`Toaster`/`toast` pair. Each was hand-adapted from the shadcn reference
source — so the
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

Where a page reads from right to left, ten icons are turned over. Seven point back or
on along the line: `caret-left`, `caret-right`, `reply`, `send`, `undo`, `redo` and
`logout`. Three draw lines of text from the edge they start at: `list`, `bullets` and
`quote`. The rest stay as they are. Play, pause and volume belong to a recording, a
clock goes round the same way everywhere, a check and the logo are marks rather than
directions, and digits or letters, as in `numbers` and `heading`, would be back to
front.

## Logo

The Olive wordmark is `public/olive-logo.svg`, served at `/olive-logo.svg`.
The navigation rail renders it at 68 by 25px inside the 88px column, as the
link home. Its colours belong to the artwork rather than to the token layer,
so it does not change between themes. Render it with an empty `alt` inside a
control that already has a name, and with `alt="Olive"` anywhere it stands
alone.

## Illustrations

`CourseSummit` and `CourseStart`, from
`src/components/olive/illustrations/`, are brand assets, not icons —
multi-colour SVGs marking the two ends of the course-journey track, where
they render at 48px and 50px; on `/design-system` they render at their own
88px and 100px defaults. They are the only hand-authored SVGs in the repository
and deliberately sit outside the icon layer; adding a third is a decision,
not a continuation of a pattern.

## Planner, gradebook, and notifications

Three more screens compose the same tokens and primitives above rather than
inventing their own. What follows is what each adds.

**Two tokens.** `--accent-blue-strong` is the planner's hour gutter: the
planner's own `--accent-blue` (`#3E7BFA`) measures 3.88:1 against
`--background`/`--card` and 3.64:1 against `--muted`, under AA for running
text, so the gutter reaches for the deeper `#0050A3` instead (7.85:1
against `--background`/`--card`, 7.37:1 against `--muted`), the same
relationship
`--primary-strong` already has to `--primary`. Its dark value is `#5B9BFF`
(6.81:1 / 6.28:1 / 5.88:1) rather than the light value carried over
unchanged, which would fail all three dark surfaces. `--accent-blue-strong`
is in `SURFACE_SAFE_TEXT`. `--planner-stripe` is the day grid's diagonal
hatch — paint across a span of cells, not a glyph or a control edge — so
neither the 4.5:1 text floor nor WCAG 1.4.11's 3:1 non-text floor applies to
it, the same reasoning `theme.css` already gives for `--border`; it carries
no `theme.contrast.test.ts` pairing. It still needs its own dark value,
since the light theme's pale grey wash would all but disappear on a dark
canvas: the dark theme washes the grid in low-alpha white instead of
low-alpha grey.

**The `Calendar` primitive.** `src/components/ui/calendar.tsx` wraps
`react-day-picker`'s `DayPicker`, themed to four Olive tokens (a
`--muted-foreground-subtle` weekday header, `--pill-blue`/
`--pill-blue-foreground` for today) rather than the library's own defaults.
`react-day-picker` never renders a caller's custom `modifiers` as DOM
attributes — only into a day cell's class list — so `Calendar` supplies its
own `Day` component, `CalendarDay`, that turns every non-internal, truthy
modifier into a `data-<kebab-case-name>` attribute (`hasEvent: true` becomes
`data-has-event="true"`), a selector-friendly shape in the same spirit as
`data-slot` elsewhere in this directory. That names the day; it does not
paint it. `MiniCalendar` dots its event days through `modifiersClassNames`,
`react-day-picker`'s own API for that, and the attribute is what lets a test
say which day carries an event — a stylesheet could select on it too, though
none does. `timeZone` defaults to `utc`, because every date this app hands a
calendar is an instant at UTC midnight and the library's own default
`DateLib` would resolve its calendar fields in the reader's local zone,
rendering the previous day — and, at the turn of a month, the previous
month — for anyone west of Greenwich. The days themselves are worked out in the
institution's zone before the calendar is given them. `showOutsideDays`
defaults to `true` and `weekStartsOn` to `1` (Monday), both overridable,
because `react-day-picker`'s own unset defaults are the opposite of what
this app's calendars need.

**Score ring and progress chain.** `ScoreRing` and `ProgressChain`
(`src/components/olive/grades/`) reuse `CourseJourney`'s own node colours —
`done` on `--primary`/`--primary-foreground`, `available` on `--accent`/
`--primary-strong`, `current` on `--pill-yellow`/`--pill-yellow-foreground`
— for the same reason: raw `--olive` fails both the 4.5:1 text floor and the
3:1 non-text floor a filled node needs, and a translucent wash composited
over `--card` breaks the day `.dark` redefines that token underneath it.
Unlike the journey, no chain node carries a coloured border: the design's
own per-state border would reintroduce that exact problem for a ring with
no text of its own to fail a floor over, so every state here is a plain
fill instead. Every node shows its own ordinal in every state, `done`
included — the one place this chain does not mirror the journey's
check/lock glyphs, matching the source design's own markup rather than a
CSS reading of it. A connector is solid when the node before it is
`done`, dashed otherwise, read off the design's actual rendered markup
rather than inferred from its CSS class rules alone. `ScoreRing`'s dashed
border substitutes `--secondary` for the design's literal `--olive-mint`
(the same hex in the light theme, but `--secondary` is the token `.dark`
redefines) and `--pill-yellow` for `--accent-yellow` on its `yellow` tone,
brand-fixed rather than composited.

**The gradebook week table.** `GradeWeek` (`src/components/olive/grades/`)
renders one `AccordionItem` and holds no disclosure state of its own — it
is built to sit inside one shared `Accordion type="multiple"` root spanning
the whole week list, because Radix's roving-tabindex keyboard pattern
(`ArrowUp`/`ArrowDown`/`Home`/`End` across headers) only works within a
single root; a private root per week would leave those keys doing nothing.
`gradeWeekAccordionValue(weekNumber)` gives the page and any test the same
id string rather than each deriving its own. The week header's own pass/fail
word renders `text-foreground`, not the `--primary`/`--destructive` pairing
its filled verdict circle uses: the design's own cascade scopes the coloured
word rule to `.grade-table` (the item rows) and never to the week header's
own badge, and neither `--primary` (4.31:1 on `--muted`, 3.63:1 on
`--border`) nor `--destructive` (3.94:1 on `--border`) clears AA as text on
this component's two backgrounds regardless. The filled circle behind the
check or cross stays `--primary`/`--destructive`, since a filled icon only
needs WCAG 1.4.11's 3:1 non-text floor, which both tokens clear. An item
row's own verdict carries the word in `aria-label` only, never as visible
text: the design repeats "Passed" once per graded row beside the week's own
single verdict, indistinguishable at a glance or by screen reader from it.

**Planner event card and the now-line.** `PlannerEventCard`
(`src/components/olive/planner/`) does exactly one piece of arithmetic —
turning `column`/`columnCount` into a percentage `insetInlineStart`/`width` — everything
else it paints is handed to it by `getPlanner`/`layoutDayEvents`. Every
event kind reaches for one of `Badge`'s audited pairs rather than a raw
token: `lecture` → `pill-blue`, `lab` → `primary`, `exam` → `destructive`,
`assignment-due` → `pill-yellow` — the design's own literal fills
(`--accent-blue` at 3.88:1, `--olive` at 2.50:1) both fail AA behind white
text. `NowLine`'s pill, dot, and rule are all `--destructive`, not the
design's `--accent-red` (4.09:1, under AA): only the pill carries text, but
`theme.css`'s own comment on the token pair states the split plainly —
`--destructive` is for text, `--accent-red` for dots and rails without any
— and one marker painted consistently reads better than a pill in one red
and a dot in another. `NowLine` is never `aria-hidden`: its time label is
the only place the current time is drawn anywhere on the screen.

**Day and week grids.** `PlannerDayGrid` and `PlannerWeekGrid`
(`src/components/olive/planner/`) place every child — hour labels, event
cards, the now-line — by an explicit pixel or percentage offset, never by a
parent's own CSS padding: an absolutely-positioned descendant's containing
block is its nearest positioned ancestor's _padding box_, so a parent's
`padding-inline-start` does nothing to a child positioned with
`inset-inline-start: 0`. The day
grid paints `--planner-stripe`'s hatch as an inline `backgroundImage`
rather than a Tailwind `bg-[...]` class, because `background` is a
shorthand — a class built from it would reset `background-color` to its
initial value even though `twMerge` keeps both classes, silently erasing
the card surface underneath the hatch. `PlannerEventCard` carries
`overflow-hidden`: in a week-grid column, which can run under 200px wide, a
two-badge row can lay out wider than the space left for it, and a badge's
own pill would otherwise paint past the card's edge into the neighbouring
day's column.

**Mini calendar, filters, and the planner route.** This screen holds no
client state at all — not for the active filter, the active view, or the
calendar's own highlighted day. `plannerHref({ view, date, kind })`
(`src/lib/routes.ts`) builds the one query-string shape both the Day/Week
toggle and every `PlannerFilters` chip use, so "choosing" any of them is
navigation, never a state update. `PlannerFilters` renders only the four
chips that filter a real `CalendarEventKind` (All, Lectures, Labs, Exams);
the design's own "Filters" and "Assignments" chips open to nothing and are
both omitted. `MiniCalendar` composes `Calendar` entirely through its
public props and reuses its `today` prop to mean "the day this screen is
showing" rather than inventing a second highlight concept. It carries
`'use client'` because it passes a function prop (`labels.labelGridcell`)
to `Calendar`, and a Server Component cannot hand a function across that
boundary — the one finding here a component-level test cannot see at all,
since `jsdom` renders with no server/client split to violate.

**What browser-only checks caught.** `e2e/planner.spec.ts`,
`e2e/grades.spec.ts`, and `e2e/notifications.spec.ts` scan all three
screens with `@axe-core/playwright`. The gradebook scan found two real
violations that only appear on a course with marked weeks (the accordion
markup an empty course never renders): `aria-prohibited-attr`, from an
`aria-label` on a bare `<span>` — whose implicit `generic` role the ARIA
spec excludes from name calculation, so the label was silently discarded —
fixed by giving the verdict chip `role="img"`; and `heading-order`, from
`AccordionHeader`'s unconditional `<h3>` landing directly under the page's
own `<h1>`, fixed the same way `CoursesPage` already fixes the identical
gap, with a `<h2 className="sr-only">`. `e2e/geometry.spec.ts` pins five
more literal pixel values a unit suite cannot see because `jsdom` resolves
no layout at all: the day grid's 80px hour spacing, the event card's 16px
radius, the gradebook chain node's 32px diameter, the score ring's 76px
diameter, and the notification row's 36px kind circle — plus one
non-numeric check that a two-column planner event's badge row paints
nothing past its own week-grid day column, the fix `overflow-hidden` above
makes provable in a real browser rather than merely present in the class
list.
