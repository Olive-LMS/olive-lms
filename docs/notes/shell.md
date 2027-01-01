# Application shell — engineering notes

Written as each area lands; consolidated into the wiki once the shell is complete.

## Ink tiers and text-safe colour tokens

**Audience:** Contributors styling any component.

**Public surface:** `--muted-foreground-subtle`, `--primary-strong`, exposed as
the Tailwind classes `text-muted-foreground-subtle` and `text-primary-strong`.

**What a reader must understand:** Three ink tiers exist, and all three can
carry text: `--foreground` (16.85:1 on white), `--muted-foreground` (7.04:1),
and `--muted-foreground-subtle` (4.86:1). `--primary` is a _fill_ token — as
text it measures 4.31:1 on `--muted`, under AA — so primary-coloured text uses
`--primary-strong` instead.

**How to use it:** De-emphasised text takes `text-muted-foreground-subtle`.
Primary-coloured text takes `text-primary-strong`. `text-primary` is for fills
and icons that carry no text.

**Gotchas:** `theme.contrast.test.ts` does not measure all three tiers against
all three surfaces — only six of the nine tier-by-surface combinations are
asserted. `--foreground` is measured against `--background` and `--card`
only (not `--muted`); `--muted-foreground` is measured against `--muted`
only (not `--background` or `--card`); `--muted-foreground-subtle` is the
only one of the three ink tiers measured against all three surfaces, because
it alone of the three is listed in `SURFACE_SAFE_TEXT` — `--primary-strong`
is also listed there, but it is the separate primary-coloured-text token
described above, not one of the three ink tiers this section covers. Adding
a text colour without adding it to
`SURFACE_SAFE_TEXT` means it is unmeasured, not that it is safe — axe will
not catch it either, because its contrast rule only evaluates text that is
actually rendered on a scanned page.

**Why it is this way:** The source design's own faint ink is #8F90A6 at 3.13:1,
used for the inactive navigation labels and the search placeholder. Rather than
darkening it at each call site, the fix is a token that cannot be misused, so
the failure cannot come back. `--primary-strong` duplicates `--primary-hover`'s
current value deliberately: one is an interaction state, the other a text
colour, and a future change to either must not silently move the other.

**Wiki page this feeds:** Design-System.md

## Avatars and menus

**Audience:** Contributors building the header and any other account surface.

**Public surface:** `Avatar`, `AvatarImage`, `AvatarFallback` from
`src/components/ui/avatar`, with a `size` prop of `'sm' | 'default' | 'lg'`
(28 / 36 / 48px, defaulting to 36px); the standard shadcn `DropdownMenu*`
family from `src/components/ui/dropdown-menu`.

**What a reader must understand:** `AvatarFallback` fills with the
mint-to-olive gradient (`bg-linear-to-br from-olive-mint to-olive`) and sets
its initials in `text-secondary-foreground`, not white. `DropdownMenuContent`
carries the Olive surface treatment — `rounded-2xl border border-border
bg-popover shadow-card-lg` — instead of the CLI's default white popover, and
`DropdownMenuItem` highlights on `focus:bg-muted focus:text-foreground`.
Neither component adds a `focus-visible:` ring of its own, and the CLI's
`outline-hidden` utility was stripped from every interactive row in the
dropdown family — left in place it would have out-cascaded the audited
`:focus-visible` outline in `globals.css`, since Tailwind's utilities layer
sits after `@layer base` in the stylesheet.

**Why it is this way:** The gradient runs from mint to olive, and white text
fails against both ends (1.63:1 on mint, 2.50:1 on olive) — nowhere near
WCAG's 4.5:1 for normal text. `--secondary-foreground` is 10.32:1 on mint and
holds up on olive too, so the initials read clearly across the whole
gradient rather than only at one end of it.

**Wiki page this feeds:** Design-System.md

## Form controls

**Audience:** Contributors building forms.

**Public surface:** `Input` and `Switch` from `src/components/ui`.

**What a reader must understand:** Both are control-boundary components: an
`Input`'s edge and a `Switch`'s unchecked track are the only things that make
the control perceivable, so both read `--input-border` rather than the
decorative `--border` hairline. `Input`'s placeholder text uses
`text-muted-foreground-subtle`, not a raw grey, so it stays readable at AA.
Neither component carries a `focus-visible:` ring of its own — the audited
`:focus-visible` outline in `globals.css` already covers them.

**Why it is this way:** `--input` aliases `--input-border` in `theme.css`, so
that any upstream shadcn component styled with `border-input` inherits our
3:1 boundary for free. Upstream shadcn's `Switch`, however, also uses
`--input` as a _fill_ for the unchecked track, not a border — a pattern we
inherited rather than designed. Because our `--input` is the same mid-grey as
`--input-border` rather than a pale hairline, the track renders visibly
grey instead of a faint neutral tone. This is deliberate, not a bug to
correct: a track is a control boundary in its own right, and it needs the
same 3:1 to be perceivable. Anyone diffing this component against upstream
shadcn documentation will notice the track reads darker than they expect;
that difference is the point.

**Wiki page this feeds:** Design-System.md

## Progress and Skeleton

**Audience:** Contributors building any loading or completion state — course
progress bars, upload indicators, placeholder content while a fetch resolves.

**Public surface:** `Progress` and `Skeleton` from `src/components/ui`.
`Progress` takes Radix's root props plus `value?: number`; `Skeleton` takes
`React.ComponentProps<'div'>`.

**What a reader must understand:** Both are surface treatments over
`--muted`, but only `Skeleton` is single-element. `Progress` renders two:
a `bg-muted` `Root` rail and a `bg-primary` `Indicator` that fills from the
start of the line inside it, its width driven by an inline `translateX(-${100 -
value}%)` rather than a class, since the fill amount is arbitrary and not
enumerable as Tailwind utilities. A transform knows nothing of direction, so
the rail is turned over whole with `rtl:-scale-x-100`. `Skeleton` is a plain `div` with
`animate-pulse rounded-xl bg-muted`; it carries `aria-hidden="true"`
by default, but that attribute sits before the `{...props}` spread, so a
caller who genuinely needs the placeholder announced can still override it.
Neither component adds a `focus-visible:` ring of its own.

**Why it is this way:** `Skeleton` defaults to `aria-hidden` because a screen
reader announcing a dozen empty placeholder boxes is noise — the loading
state itself is communicated by the region's own `aria-busy` or a live
region, not by the boxes standing in for content. The CLI's generated
`Skeleton` used `bg-accent`, and `Progress`'s CLI output used `bg-primary/20`
for its rail — neither colour has any semantic meaning for a placeholder or
a rail. Both became `bg-muted`, the token this codebase already uses for
inert surfaces, so a reader scanning either component's classes doesn't have
to learn a one-off exception to the surface vocabulary used everywhere else.

**Wiki page this feeds:** Design-System.md

## Tabs and Accordion

**Audience:** Contributors building course units, weekly grade breakdowns, or
any other disclosure UI.

**Public surface:** `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` and
`Accordion`, `AccordionItem`, `AccordionTrigger`, `AccordionContent` from
`src/components/ui`.

**What a reader must understand:** Both primitives share the same segmented
pill language. `TabsList` is a `rounded-full bg-muted` track holding idle
labels in `text-muted-foreground-subtle`; the selected `TabsTrigger` lifts
onto `bg-card` with `shadow-pop`, reading as a raised pill rather than an
underline. `AccordionTrigger` reads `hover:text-primary-strong` and its
chevron rotates 180° on open via `[&[data-state=open]>svg]:rotate-180`;
`AccordionContent`'s open/close transition is driven by
`--animate-accordion-down` / `--animate-accordion-up`, declared in
`globals.css`'s `@theme inline` block alongside their `@keyframes` — Tailwind
v4 has no config file to hang animation utilities off, so they live directly
in the stylesheet with every other token here. Neither component adds a
`focus-visible:` ring of its own; the audited `:focus-visible` outline in
`globals.css` already covers both. `Sheet` and `DropdownMenu` take their
movement from `tw-animate-css`, which `globals.css` imports; see
Design-System.md.

**Why it is this way:** The source design uses one segmented-control language
for both a tab strip and an accordion's open/closed disclosure state, so the
two were re-themed together off the CLI's default underline-tabs and
plain-divider-accordion treatment rather than left to diverge.
`AccordionItem` reads `border-border`, the decorative hairline, rather than
`--input-border` — a week divider separates content, it is not a control
boundary that needs to be independently perceivable the way an `Input`'s edge
or a `Switch`'s track does.

**Wiki page this feeds:** Design-System.md

## Sheet and toast notifications

**Audience:** Contributors building a filter panel, a quick-add drawer, or any
other surface that needs to raise a toast.

**Public surface:** `Sheet`, `SheetTrigger`, `SheetClose`, `SheetContent`
(`side?: 'top' | 'end' | 'bottom' | 'start'`, defaulting to `end`;
`showCloseButton?: boolean`, defaulting to `true`), `SheetHeader`,
`SheetFooter`, `SheetTitle`, `SheetDescription` from
`src/components/ui/sheet`; `Toaster` and `toast` from
`src/components/ui/sonner`.

**What a reader must understand:** Sheet is Radix's Dialog under a different
name (`Dialog as SheetPrimitive` from the `radix-ui` package) — it opens as a
`dialog` role, not a distinct ARIA pattern, so it takes the same
`aria-label`/`SheetTitle` accessible-name rules any dialog does.
`SheetContent` reads `bg-card p-6 shadow-card-lg`, and its `side` prop is a
real `cva` variant axis (four distinct edge treatments, each with its own
slide-in/out and border side) rather than the CLI's inline
`cn(base, side === 'x' && '...')` chain. Every export carries its CLI
`data-slot`, unchanged. The toast wrapper re-exports `toast` from `sonner`
alongside `Toaster` — `import { Toaster, toast } from '@/components/ui/sonner'`
— so call sites never import `sonner` directly and the notification provider
can be swapped later without touching every call site. `Toaster` sets
`toastOptions.classNames` so a raised toast reads `rounded-2xl border
border-border bg-card text-foreground shadow-card-lg`, with its description
in `text-muted-foreground`, rather than the CLI's default popover-token skin.
The CLI's generated `Toaster` also called `useTheme()` from `next-themes` to
pass sonner a `theme` prop; that dependency and the call were both removed.
This codebase has no `next-themes` provider anywhere — dark mode is a `.dark`
class toggled directly by `olive/theme-toggle.tsx` — so `useTheme()` was
resolving through `next-themes`' no-op default context to a hardcoded
`'system'` on every render, never anything real. `toastOptions.classNames`
above is what actually skins a toast, and those are plain Tailwind utilities
reading the same tokens as everything else in this file, so they already
follow the `.dark` class correctly with no theme prop involved. Whether this
codebase adopts a real theme provider is a decision for the application
shell, not something to settle quietly inside a toast wrapper.

**Why it is this way:** Sonner's `<Toaster />` calls `window.matchMedia` on
mount to read the system colour-scheme preference, which jsdom does not
implement — every test that rendered it crashed with `window.matchMedia is
not a function` until a no-op polyfill was added to `vitest.setup.ts`,
alongside the `@testing-library/jest-dom/vitest` import that already lived
there. That's a real gap being
closed, not a weakened assertion: the toast tests still raise a toast through
`<Toaster />` and assert the rendered message and sonner's own `aria-live`
region (`aria-live="polite"`, set by sonner itself on the toast list)
directly. `SheetOverlay` keeps the CLI's `bg-black/50` — a deliberate,
named exception to the no-colour-literal rule, not an oversight: a scrim
carries no text and has no WCAG threshold of its own, and literal black is
what both Radix's and shadcn's own examples ship. It is not, on its own,
enough to separate a sheet from the page in dark mode: composited over the
dark theme's `--background` (`#0F1117`) it measures 1.06:1, and 1.12:1 over
`--card` — near-imperceptible, and not something more alpha can fix, since
even a fully opaque black over `--background` only reaches 1.11:1 (the
surface underneath is already close to black, so there is no luminance
headroom for a translucent black to open up). `SheetOverlay` also carries
`backdrop-blur-sm`, which is what actually separates the sheet from the page
in dark mode — blur is a depth cue that does not depend on luminance
contrast the way alpha does. In light mode the alpha alone is doing real
work: `bg-black/50` over `--background` (`#FFFFFF`) composites to roughly
4:1. `--foreground` was considered and rejected as the scrim colour — it
would flip the overlay to a _light_ wash in dark mode, since `--foreground`
is near-white there — and no token in `theme.css` represents an
always-dark overlay.

**Wiki page this feeds:** Design-System.md

## Navigation configuration and route matching

**Audience:** Contributors building the sidebar, the mobile bottom bar, or any
other surface that needs to know which destination the current URL belongs to.

**Public surface:** `LEARNER_NAV`, `EDUCATOR_NAV`, `ADMIN_NAV`,
`NAV_BY_PERSONA` (keyed by `Persona`, `'learn' | 'teach' | 'admin'`),
`activeNavId(nav, pathname)`, `MOBILE_NAV_LIMIT`, and `mobileNav(nav)` from
`src/components/olive/shell/nav-config`. `NavItem` is `{ id, href, icon,
matches? }`, where `icon` is an `IconName` from `src/components/olive/icon` and
`id` also names the item's label, `shell.nav.<id>` in the message catalogue.

**What a reader must understand:** `activeNavId` walks every item's `href`
plus its optional `matches` list and returns the id of whichever prefix is
both a genuine ancestor of `pathname` and the longest one that qualifies.
Declaration order cannot affect that result for any of these three navs.
`isUnder` requires `pathname` to equal `prefix` or to start with
`` `${prefix}/` ``, so a match forces the first `prefix.length` characters of
`pathname` to equal `prefix` exactly — which means two _distinct_ prefixes of
the same length can never both match the same `pathname`. All three navs do
contain same-length prefixes (`LEARNER_NAV` alone has three such groups —
`/search` and `/grades` at length 7; `/courses`, `/planner`, `/profile` and
`/support` at length 8; `/messages` and `/settings` at length 9 — and
`EDUCATOR_NAV` has `/teaching/content` and `/teaching/grading` at length 17),
but every pair is distinct text, so by the argument above none of them can
tie in practice. The comparison is a strict `prefix.length > best.length`, so
the only pairing declaration order actually decides is two items declaring
the _identical_ prefix string — in that case whichever is declared first
keeps the win over a later, equally specific duplicate. None of the three
navs here repeats a prefix, but an ad hoc array built the same way is
unguarded against it. "Ancestor" means `pathname`
equals the prefix or continues past it with a `/`; a bare string prefix would
let `/administration` light up the `/admin` item, which is a different,
unrelated page. `activeNavId` expects `pathname` to already be a bare path —
no query string, no hash. A caller that passes one through unstripped gets a
silent `null` rather than a thrown error or a match on the base route; this
is a stated precondition, not a case the function defends against, because
its only real caller, Next.js's `usePathname()`, never includes a query
string in the first place. The module has no dependency on React, Next.js, or
the DOM — it is plain TypeScript so its route-matching logic can be exercised
directly in tests without rendering anything, and so it can be imported from
server or client code alike later. `mobileNav` truncates to
`MOBILE_NAV_LIMIT` (5) items, keeping a nav's declared order; a nav that
already fits is returned as-is.

**Why it is this way:** Longest-prefix matching, not declaration order, is
what makes the admin nav resolve correctly: `/admin` and `/admin/people` are
both real destinations, `/admin/people/42` must resolve to `people`, and that
only works if the more specific prefix is preferred regardless of which item
was declared first. `matches` exists because several screens — notifications,
the profile page, the support page, search — have no nav entry of their own;
without an alias list those routes would leave every sidebar item unmarked
rather than falling back to the destination a user would call "where I
actually am" (the dashboard, settings, or courses, respectively).

**Wiki page this feeds:** Architecture-Overview.md

## Table

**Audience:** Contributors building the gradebook grid or any other tabular
surface.

**Public surface:** `Table`, `TableHeader`, `TableBody`, `TableFooter`,
`TableRow`, `TableHead`, `TableCell`, `TableCaption` from
`src/components/ui/table`. Plain HTML elements throughout — no Radix
primitive underneath.

**What a reader must understand:** `Table` renders a `relative w-full
overflow-x-auto` wrapper div (`data-slot="table-container"`) around the
`<table>` itself; that wrapper is load-bearing, not decorative — a gradebook
is wide, and without it the page scrolls horizontally instead of the table.
`TableHeader` and `TableRow` both read `border-border`, the decorative
hairline, not `--input-border`: a row separator carries no meaning on its own
and sits between two surfaces, so WCAG 1.4.11's 3:1 boundary requirement does
not apply the way it does to an `Input`'s edge. `TableHead` sets its label in
`text-muted-foreground-subtle` — the same de-emphasised ink tier used
elsewhere — rather than the CLI's default full-strength `text-foreground`.
There is no alternating-row background anywhere in the component; rows are
separated by the hairline alone plus generous cell padding (`px-4 py-3` on
`TableCell`, `h-11` on `TableHead`). As with every other primitive in this
file, none of the exports add a `focus-visible:` ring of their own.

**Why it is this way:** The CLI's default styling (a full-contrast header
label, a heavier row treatment) fights the source design's quieter table
language, which relies on whitespace and a single hairline rather than
banding to separate rows — the gradebook grid that will sit on top of this
primitive is the densest surface in the product, and heavy row treatment
there would be exhausting to read at that density. `--border` and
`--input-border` stay two different tokens for the same reason they do
everywhere else in this codebase: one bounds an interactive control, the
other separates decorative surfaces, and a row is the latter.

**Wiki page this feeds:** Design-System.md

## The application header and its unread counts

**Audience:** Contributors touching the application shell or building any
surface that needs to raise an unread count.

**Public surface:** `AppHeader` from
`src/components/olive/shell/app-header`, a client component taking the
person's `initials`, the `workspaces` they can open, and their `unread` count.
It renders the 64px banner (`h-[var(--header-h)]`) that sits beside the
navigation rail: a centred search field, links to Messages and Notifications,
a Chat button, and an account `DropdownMenu` holding the workspaces (when
there is more than one), Profile, Settings and Sign out.

**What a reader must understand:** The search field is two nested landmarks,
not one: a `<form role="search">` wrapping an `<input type="search"
aria-label="Search Olive">`. The `type="search"` is load-bearing, not
cosmetic — it is what gives the input its accessible `searchbox` role in the
first place; an `<input type="text">` with the same `aria-label` has no
`searchbox` role for `getByRole('searchbox', …)` to find, `role="search"` on
the form describes a different, containing landmark. The
Notifications link carries its unread count in its own accessible name —
`aria-label="Notifications, 3 unread"` — rather than in the visible dot, which
is `aria-hidden`: a red dot carries no information at all once it can't be
seen. With nothing unread there is no dot and the name is plain
"Notifications". The dot reads `bg-destructive`
rather than the raw `--accent-red` theme.css reserves for exactly this kind
of textless dot — `--accent-red` has no Tailwind class, since it was never
added to `globals.css`'s `@theme inline` block, and adding one there to
save a single textless dot from reaching for an already-audited pair
instead is not a trade worth making. `bg-destructive` is the same choice
`Badge`'s existing `red` variant already makes, so this isn't a one-off
substitution. The
header now collapses at the same 768px breakpoint the rail and the compact
bottom bar switch on: the centred `<form role="search">` is `hidden
md:flex`, and a `Search`-labelled icon button, `md:hidden`, opens a `Sheet`
(`side="top"`) holding a `SheetTitle` and a second `Input` carrying the same
`aria-label="Search Olive"` and placeholder as the desktop field. That
second `Input` is a separate element, not the desktop one relocated —
`SheetContent` portals to `document.body` and Radix unmounts it entirely
while closed, so there is no way to hand the same DOM node between the two.
Only one is ever both mounted and visible at a given width: below 768px the
desktop form is `display:none` and the sheet's copy doesn't exist until
opened; at and above 768px the sheet's copy is never mounted at all. A
duplicate `aria-label` sitting unmounted or `display:none` is not itself an
accessibility fault — assistive technology only ever encounters the one
that's actually rendered and visible. Both search `Input`s carry `bg-muted`
but no border override, so they take `Input`'s own `border-input-border` —
a deliberate deviation from the source design, covered below.

**Why it is this way:** `Avatar`, `DropdownMenu`, `Input`, and `Icon` all
predate this component and already carry the token and focus-handling
decisions recorded elsewhere in this file — `AppHeader` composes them rather
than re-deciding any of that. Nothing here adds a `focus-visible:` ring of
its own, for the same reason: `globals.css`'s audited `:focus-visible`
outline already covers every interactive element composed in, and a
component-local `focus:` or `outline-none` would silently replace a
measured indicator with an unmeasured one.

**Deviation from the source design — the search field's border:** The
source design's search field is a borderless filled pill: no edge, just
`bg-muted` sitting on the header's `bg-card`. Reproducing that literally
with `border-transparent` would override `Input`'s own `border-input-border`,
since `cn()` resolves conflicting Tailwind utilities in favour of whichever
comes last. With no border, the only edge the control would have is the
colour change from `--muted` to `--card` — 1.06:1 in the light theme and
1.07:1 in the dark theme, far under the 3:1 WCAG 1.4.11 requires for the
boundary of an interactive control (`theme.contrast.test.ts` cannot catch
this on its own: it asserts `--input-border` clears 3:1 against every
surface, but nothing forces `Input`'s two header call sites to actually use
it, and `input.test.tsx` only proves the component's own default carries
the class). Both `Input`s keep `bg-muted` and drop the `border-transparent`
override, taking `Input`'s default `border-input-border` instead — 3.49:1
on `--card` in the light theme, 3.76:1 in the dark theme, both clearing
3:1. This is not the source design's borderless pill, and that is
deliberate: a search field a keyboard or low-vision user cannot locate on
the page is not a design detail worth reproducing faithfully. The same call
applies to four of the source design's own colour pairings — white text on
raw `--olive`, `--olive-mint`, `--accent-blue` and `--accent-red` — which
all fail AA outright and are darkened into `--primary`, `--secondary`,
`--destructive` and the blue pill token rather than reproduced verbatim
(see ADR 0002).

**Wiki page this feeds:** Design-System.md

## The navigation rail and its overhanging active tab

**Audience:** Contributors touching the application shell or anything that
renders inside the 88px sidebar.

**Public surface:** `SidebarRail` from
`src/components/olive/shell/sidebar-rail`, a client component taking `nav:
readonly NavItem[]` (see `nav-config`) and rendering it as the persona's
primary navigation landmark (`<nav aria-label="Primary">`).

**What a reader must understand:** The active item's identity is carried
four separate ways at once — an overhanging tab painted in `--card`, the
label's own shift from `--muted-foreground-subtle` to `--card-foreground`,
`aria-current="page"`, and a yellow icon colour — not just one. The tab is a
`::before` pseudo-element on each nav `Link` that extends 16px past the
rail's own inner edge (`-end-4`) so it reads as punched out of the rounded
corner of the content canvas beside it. Two structural properties keep that
illusion intact and both are easy to break without any test noticing: first,
any `overflow-hidden` on the `aside`, the `nav`, or a link clips the
overhang invisibly, which is why the component's test suite scans every one
of those elements for that class; second, the tab sits at `-z-10` to paint
behind the icon and label, and that depends on exactly which element forms
the stacking context it resolves within. The `aside` is that element:
`position: sticky` establishes a stacking context unconditionally, and the
`aside`'s own `z-5` is what lets the whole rail, as one stacking unit, paint
above the adjoining content canvas — which is what makes the overhang
visible in the first place. Inside that one context, CSS's paint order still
puts a negative z-index behind ordinary in-flow content, which is why the
tab stays behind the icon and label rather than covering them. Giving the
link, or anything between the link and the `aside`, its own `transform`,
`filter`, sub-1 `opacity`, `will-change`, or an explicit `z-index` alongside
`position` would open a second stacking context between the two elements
this reasoning depends on, and needs to be checked against it rather than
assumed harmless. The active icon's yellow (`--accent-yellow`) is only
1.55:1 against the card surface and is deliberately left that way, because
it is one of four redundant signals for the active state rather than the
sole one, so WCAG 1.4.11's non-text contrast threshold does not apply to it.

**Why it is this way:** The punched-tab treatment is the single most
recognisable piece of this product's visual identity, and it depends on two
CSS properties (`overflow` and stacking-context formation) that are
invisible in a diff and produce no visual regression in a screenshot taken
from the wrong angle — a change days or months later that adds
`overflow-hidden` for an unrelated reason, or wraps the rail in a
transformed container for an animation, would silently flatten it. Guarding
both explicitly in the test suite, and naming them here, turns a silent
visual regression into a build failure.

**Wiki page this feeds:** Design-System.md

## The application shell and its three persona route groups

**Audience:** Contributors adding a screen to any persona, or touching how
the rail, header and canvas fit together.

**Public surface:** `AppShell` from `src/components/olive/shell/app-shell`, a
**server** component taking `nav: readonly NavItem[]`, `user` (initials and
role), `unread` and `children: React.ReactNode`. `Fab` from `src/components/olive/shell/fab`, a client
component taking no props. Three route groups — `(learn)`, `(teach)`,
`(admin)` — each with a `layout.tsx` that checks who is signed in and renders `<AppShell
nav={NAV_BY_PERSONA.<persona>} …>{children}</AppShell>`, plus one placeholder
page per route the persona's layout serves — the nav items themselves
(`Dashboard`, `Courses`, …) and the handful of screens `nav-config`'s
`matches` lists point at without owning a nav entry of their own
(`profile`, `notifications`, `support`, `search`). `src/app/page.tsx`
redirects to the area for the person's role.

**What a reader must understand:** `AppShell` carries no `'use client'`
directive — it is the one place in the shell that stays server-rendered, so
every placeholder page composed inside it (and every real screen that
replaces one later) renders on the server by default too. Five of the
pieces it composes are themselves client components — `SidebarRail`,
`AppHeader` and `Toaster` (all pre-existing, the last from
`components/ui/sonner`), `Fab`, and `MobileNav` — but `AppShell` itself is
not one of them, which is what keeps `children` server-rendered. `AppShell` decides nothing based on who is
signed in — it receives `nav` as a prop and passes it straight through to
both `SidebarRail` and `MobileNav`; persona separation is entirely a routing
concern, carried by which of the three `layout.tsx` files a request lands
in, not by anything `AppShell` inspects. The frame is a CSS grid, `grid-rows-[var(--header-h)_1fr]`
on a single column below 768px and `md:grid-cols-[var(--sidebar-w)_1fr]`
above it (`--header-h` is 64px, `--sidebar-w` is 88px, both from
`theme.css`); the rail's wrapper is `hidden md:contents` so it occupies no
space and renders nothing below that breakpoint. `MobileNav` is what
replaces it there: its own `md:hidden` switches at the identical
breakpoint — the rail is present at 768px and absent at 767px, and the bar
is exactly the reverse — so the two are never both on screen and never both
absent. `Fab` has no such breakpoint: it
renders at every width, fixed at `bottom-[84px]` so it clears `MobileNav`'s
64px bar, falling back to `bottom-5` at `md:` once that bar is hidden and
the offset is no longer needed. The skip link is the first element in the DOM, an anchor
to `#main` that is visually hidden until it receives focus
(`sr-only focus:not-sr-only …`); the `<main>` it targets carries `id="main"`
directly, so a keyboard user's first tab stop bypasses the rail and header
entirely. Every placeholder page is a single `<h1>` plus one factual
sentence — no fixtures, no fetched data, no interactivity — because this
part of the codebase is the frame and the routes, not the screens that will
eventually fill them. `/admin/operations` also says whether email is
configured.

**Why it is this way:** `AppShell` is told who is signed in and never asks. A
session lookup or role check inside it would sit apart from the pages it
frames, and a page has to check for itself anyway, because moving between two
pages that share a layout renders the page alone. Route groups, rather
than a single dynamic segment like `/[persona]/dashboard`, keep each
persona's URLs plain (`/teaching`, not `/teach/teaching`) while still sharing
one `AppShell` and one `layout.tsx` per group. The FAB's `bottom-[84px]`
offset is arithmetic, not a guess: it is the 64px bar plus the 20px
clearance `bottom-5` already gives a desktop FAB, so the button sits clear
of the touch target `MobileNav` occupies at exactly that strip: at 375px
the FAB's bottom edge sits a further 20px above the bar's top edge.

**Wiki page this feeds:** Architecture-Overview.md

## The theme toggle

**Audience:** Contributors touching the application shell or the theme.

**Public surface:** `ThemeToggle` from `src/components/olive/theme-toggle`,
with `placement` `'page'`, `'rail'` or `'bar'`; `THEME_KEY` and
`THEME_SCRIPT` from `src/components/olive/theme`.

**What a reader must understand:** The theme is the `.dark` class on `<html>`,
and every toggle reads it from there, so two toggles on one page agree without
a provider. A choice is written to `localStorage`; `THEME_SCRIPT`, in the root
layout's `<head>`, applies it before the page paints. The button is named
"Dark mode" in both states and `aria-pressed` carries which one is on. Where
storage is blocked, the choice lasts until the page is reloaded.

**Why it is this way:** The server does not know what a browser has stored, so
it renders the page light and the script corrects it before anything is drawn.
`<html>` carries `suppressHydrationWarning` because its class can differ from
what the server sent.

**Wiki page this feeds:** Design-System.md

## The compact bottom bar and the responsive header bands

**Audience:** Contributors touching the application shell below 768px, or
adding a new destination to any persona's navigation.

**Public surface:** `MobileNav` from `src/components/olive/shell/mobile-nav`,
a client component taking the same `nav: readonly NavItem[]` shape
`SidebarRail` does, rendering `<nav aria-label="Primary, compact">`.
`AppShell` renders it immediately before `Fab`. `AppHeader`'s search field
now collapses at the same breakpoint, built from the existing `Sheet`
primitives rather than a new overlay mechanism.

**What a reader must understand:** `MobileNav` maps `mobileNav(nav)`, not
`nav` itself, so it never shows more than `MOBILE_NAV_LIMIT` (5)
destinations; on `LEARNER_NAV`'s six items that drops `Settings`, which
stays reachable from the header's account menu instead. After the
destinations comes `ThemeToggle`, so a bar with five of them holds six items,
each 62px wide at 375px. The bar is
`md:hidden` and the rail's wrapper in `app-shell.tsx` is `hidden
md:contents` — both switch at Tailwind's default `md` breakpoint (768px):
the rail is present at 768px and absent at 767px, and the bar is exactly
the reverse, so the two landmarks are never both on screen and never both
absent. Their accessible names are
deliberately distinct — "Primary" for the rail, "Primary, compact" for the
bar — even though only one is ever visible at a time, because both render
into the DOM regardless of viewport (there is no real layout engine backing
that CSS in every environment that queries the tree, `vitest`'s `jsdom`
included) and two identically-named navigation landmarks would be a
screen-reader trap wherever that held. The active item's colour is
`text-primary-strong`, not the rail's `--accent-yellow`: the rail's yellow
measures 1.55:1 and stays legible only because it is one signal among four —
an overhanging punched-out tab, the label's own shift to `--card-foreground`,
`aria-current`, and the icon colour itself. This bar has neither the tab nor
a label colour that changes, so
only `aria-current` and the icon colour carry the active state here, and the
colour has to clear real contrast on its own: `text-primary-strong`
measures 6.56:1 against `--card`. The content canvas's rounded corner
beside the rail (`md:rounded-ss-xl` in `app-shell.tsx`) computes to
`border-top-left-radius: 24px` at 768px and `0px` at 375px, the literal
value the source design's own `.canvas` uses. `Fab`
clears the bar with a `bottom-[84px]` offset below `md:`,
falling back to `bottom-5` at and above it; in a real browser at 375px the
FAB's bottom edge sits a further 20px above the bar's top edge, matching the
64px-bar-plus-20px-clearance arithmetic exactly. `AppHeader`'s centred
`<form role="search">` is now `hidden md:flex`; below 768px a `Search`-labelled
icon button, `md:hidden`, opens a `Sheet` (`side="top"`) holding a
`SheetTitle` ("Search Olive") and a second `Input`, carrying the identical
`aria-label="Search Olive"` and placeholder as the desktop field. That
second `Input` is a separate element, not the desktop one relocated:
`SheetContent` portals to `document.body` and Radix unmounts it entirely
while closed, so there is no way to hand the same DOM node between the two.
Only one `searchbox` named "Search Olive" is ever both mounted and visible
at once: the desktop `Input` is `display:none` below `md:`, and the
sheet's copy doesn't exist in the DOM until the sheet opens.

**Why it is this way:** Two navigation landmarks offering the same
destinations is a genuine screen-reader trap, not a cosmetic one, which is
why the rail and the bar guard against ever coexisting two separate ways —
the shared breakpoint and the distinct names — rather than relying on
either alone. The corner radius exists so the rail's active tab can visibly
punch through it; with no rail below 768px there is nothing to punch, and
keeping the radius there would be copying the shape of the design rather
than the mechanism behind it. `MobileNav` reuses `AppHeader`'s already-built
`Sheet` primitive for the collapsed search field rather than introducing a
second overlay pattern, the same way the rest of this file has favoured one
audited mechanism over a parallel one wherever the two would do the same
job.

**Wiki page this feeds:** Design-System.md

## The design system gallery and the shell accessibility matrix

**Audience:** Contributors adding a new primitive to `src/components/ui`, or
auditing the three persona shells for an accessibility regression.

**Public surface:** `/design-system` renders a live example of fourteen of
`src/components/ui`'s component families; `Calendar` is not yet among them
— alongside the colour, button, pill, icon and
illustration sections already there: `Input`, `Switch`, `Avatar`, `DropdownMenu`, `Tabs`,
`Accordion`, `Progress`, `Skeleton`, `Table`, `Sheet`, and the `Toaster`/
`toast` pair from `sonner`, plus `Button`, `Badge` and `Card`. This is
family-level, not exhaustive at the export level: secondary exports such as
`TableFooter`, `TableCaption`, `AvatarImage`, `SheetHeader`, `SheetFooter`,
`SheetClose`, and most `DropdownMenu*` sub-exports are not themselves
rendered on the page. `e2e/shell.spec.ts`
scans `/dashboard`, `/teaching` and `/admin` with `@axe-core/playwright` at
two viewports (1280×900, 375×812) and two themes (light, and dark by adding
the `.dark` class directly — the same mechanism `olive/theme-toggle.tsx`
uses) — twelve scans in total — plus behavioural coverage for the
root-to-dashboard redirect, each persona's navigation rendering its own
destinations, the rail's overhanging active tab, the rail/bottom-bar swap at
the 768px breakpoint, the absence of horizontal scroll at 375px, and
reaching `<main>` from the skip link by keyboard alone.
`src/components/ui/data-slot-convention.test.ts` reads every non-test file
in `src/components/ui` and asserts each exported component's own
declaration contains its own kebab-case `data-slot` value — `AvatarFallback`
must contain `data-slot="avatar-fallback"`, not merely _a_ `data-slot`
somewhere nearby.

**What a reader must understand:** All twelve scans currently report zero
violations — the contrast, labelling and focus-handling decisions recorded
throughout the rest of this file hold up unchanged across every width and
theme combination the matrix adds. Two things are fixed at the source
rather than papered over in the test. First, `Button`, `Badge`, `Card`,
`CardHeader`, `CardTitle` and `CardContent` each carry a `data-slot` now —
the shadcn convention every other primitive in the directory follows, which
nothing enforces on a component that carries none until something actually
checks for it. Second, the rail/bottom-bar behavioural test needs `exact: true`
on its `getByRole('navigation', { name: 'Primary' })` calls: Playwright's
default name match is substring and case-insensitive, and "Primary,
compact" contains "Primary", so once the rail becomes `display:none` below
the breakpoint and drops out of the accessibility tree, the un-exact query
silently resolves to the bottom bar instead of correctly reporting the rail
as gone — the component was never wrong, only the query. The `data-slot`
guard reads source rather than rendering: several of these fifteen
components need a Radix provider, a portal target, or specific props just
to mount, and a text check is both cheaper and, for a plain string literal
a build step would otherwise strip of meaning, just as reliable. One
component is exempt: `Toaster` in `sonner.tsx` wraps `sonner`'s own
`Toaster`, whose `ToasterProps` type destructures a closed set of props
with no rest-spread onto its root element — a `data-slot` passed in would
compile (TypeScript's JSX checker allows unknown `data-*` attributes on any
element, not only intrinsic ones) but never reach the DOM, which is worse
than carrying none: a selector written against it would compile and then
never match anything.

**Why it is this way:** A gate that renders every primitive and scans every
shell is only worth as much as its ability to fail. Checking only whether
_any_ `data-slot` appears near a component's declaration is not enough: a
nested, unexported child can carry its own slot value and satisfy that
check even when the component's own root has none — `Switch`'s `Thumb`, for
instance, carries `data-slot="switch-thumb"` regardless of what `Switch`'s
own root carries. Matching the exact expected value, closing quote
included, rules that out. The accessibility
matrix is deliberately three shells, not one: `AppHeader`, `SidebarRail`,
`MobileNav` and `AppShell` are shared across all three route groups, but
each persona's `nav-config` entry renders different labels and
destinations, and a regression scoped to a single persona's content would
never show up scanning `/dashboard` alone.

**Wiki page this feeds:** Design-System.md

## Right to left

**Audience:** Contributors laying out any screen, and anyone changing the lint rule
or the browser test that guard it.

**Public surface:** `DirectionProvider` and `useDirection` from
`src/components/ui/direction.tsx`; `MIRRORED` in `src/components/olive/icon.tsx`;
`eslint-rules/no-physical-direction.mjs`; `e2e/right-to-left.spec.ts`.

**What a reader must understand:** A class or a style names the start or the end of
the line, and the browser works out which side that is from `dir` on `<html>`. Three
kinds of thing do not follow `dir` by themselves. A transform moves along the screen,
so it is paired with its opposite under `rtl:`. Radix, `sonner` and react-day-picker
compute sides in code, and are told through `DirectionProvider`. An icon is a picture,
and `Icon` turns over the ones in `MIRRORED`.

**How to use it:** Write `ps-4` for `pl-4` and so on; the message from `pnpm lint` says
what to write. Add a new screen to `SCREENS` in the browser test.

**Gotchas:** `start-1/2` with `-translate-x-1/2` looks like centring and is, one way
round only. Centre with `inset-x-0 mx-auto`. The browser test compares a page with
itself turned round by changing `dir` on every element that has `rtl`, and leaves out
anything inside `dir="ltr"`, such as the controls of a video. It compares boxes and not
the words inside a line, because Latin letters keep their own order inside an Arabic
sentence. `tailwind-merge` does not see `ps-4` and `pl-4` as the same property, so a
class passed in to replace one has to be written the same way.

A value that ends in a sign, such as the grade `B+`, needs `dir="auto"` around it: on its
own in a line that reads from right to left it is drawn as `+B`.

**Why it is this way:** One set of classes serves both directions, so nobody has to
remember the second. A stylesheet that swaps left for right after the fact, as RTLCSS
does, was not used: it cannot see inline styles, and a person reading the class would
not know which side it lands on. Comparing boxes was chosen over a list of things that
ought to be on the right, because a list only holds what somebody thought of.

**Wiki page this feeds:** Design-System.md
