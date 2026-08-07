# 2. Token-driven theming over component forks

Status: Accepted

## Context

The design handoff has a distinctive look — pill geometry, an inset canvas,
layered soft shadows — that generic shadcn defaults would erase. One option
is to fork each shadcn component and restyle it.

## Decision

Keep shadcn components and their APIs unchanged. Express the Olive design as
CSS custom properties in `src/app/theme.css`, mapped onto shadcn's semantic
names through Tailwind v4's `@theme inline`. Components consume semantic
tokens only; no component hard-codes a brand value.

`theme.css` is two layers, not one, and the split is a contrast decision as
much as a styling one. The raw palette tokens (`--olive`, `--olive-mint`,
`--accent-red`, `--accent-blue`, and the rest of the handoff's named
colours) are transcribed verbatim from the design and never adjusted; they
are for fills, rails, dots, and badges that carry no text of their own. The
semantic tokens layered on top (`--primary`, `--secondary`, `--accent`,
`--destructive`, each paired with a `-foreground`) are what components
actually reach for, and every pair is checked to clear WCAG AA (4.5:1) for
normal text — that check is what the two-layer split exists to make
mechanical rather than remembered.

The layers diverge exactly where contrast requires it. Four of the source
design's colour pairings fail AA when white text sits on them directly:
white on the raw brand green `--olive` (#51B688) is 2.50:1, white on
`--olive-mint` (#8EDAB7) is 1.63:1, white on `--accent-blue` (#3E7BFA) is
3.88:1, and white on `--accent-red` (#E73D3E) is 4.09:1 — all short of the
4.5:1 threshold, the last of them only just. The semantic layer resolves
each case differently rather than by one blanket rule: `--primary` uses the
deeper `--olive-dark` (#178654, 4.59:1 against white) in place of the raw
brand green; `--secondary` keeps the mint colour unchanged but pairs it
with dark text instead of white (10.32:1); `--destructive` uses a
purpose-picked deeper red (#D32F2F, 4.98:1) rather than the raw accent red;
and the blue pill token reuses the handoff's own deeper
`--accent-blue-deep` (#0050A3, 7.85:1) instead of the lighter accent blue.
None of these fixes are a per-component judgment call — each is decided
once, at the token definition, so a component that pairs a semantic
background with its matching `-foreground` (as shadcn intends) gets
AA-compliant text automatically, with nothing left for a reviewer to check
by eye.

## Consequences

Adding a shadcn component later gets the Olive look for free, and upstream
fixes remain mergeable. Re-theming becomes a token swap rather than a
component rewrite, if that capability is ever built. The cost is one level
of indirection between a hex value and its use, and a discipline that has
to be enforced in review: a hard-coded colour in a component is a defect,
and `src/app/theme.test.ts` pins the brand values against drift. The more
consequential cost is that the two layers must never be confused with each
other — reaching for a raw palette token behind text is a silent
accessibility regression that no type system catches, which is exactly why
the fix lives at the token layer instead of in per-component review
judgment: a component written against semantic tokens only cannot produce
this failure, regardless of who writes it or whether anyone thinks to check
contrast that day.
