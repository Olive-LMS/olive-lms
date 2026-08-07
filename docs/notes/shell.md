# Application shell — engineering notes

Written as each area lands; consolidated into the wiki once the shell is complete.

## Ink tiers and text-safe colour tokens

**Audience:** Contributors styling any component.

**Public surface:** `--muted-foreground-subtle`, `--primary-strong`, exposed as
the Tailwind classes `text-muted-foreground-subtle` and `text-primary-strong`.

**What a reader must understand:** Three ink tiers exist, and all three can
carry text: `--foreground` (16.85:1 on white), `--muted-foreground` (7.04:1),
and `--muted-foreground-subtle` (4.86:1). `--primary` is a *fill* token — as
text it measures 4.31:1 on `--muted`, under AA — so primary-coloured text uses
`--primary-strong` instead.

**How to use it:** De-emphasised text takes `text-muted-foreground-subtle`.
Primary-coloured text takes `text-primary-strong`. `text-primary` is for fills
and icons that carry no text.

**Gotchas:** `theme.contrast.test.ts` measures every one of these against
`--background`, `--card` and `--muted` in both themes. Adding a text colour
without adding it to `SURFACE_SAFE_TEXT` means it is unmeasured, not that it is
safe — axe will not catch it either, because its contrast rule only evaluates
text that is actually rendered on a scanned page.

**Why it is this way:** The source design's own faint ink is #8F90A6 at 3.13:1,
used for the inactive navigation labels and the search placeholder. Rather than
darkening it at each call site, the fix is a token that cannot be misused, so
the failure cannot come back. `--primary-strong` duplicates `--primary-hover`'s
current value deliberately: one is an interaction state, the other a text
colour, and a future change to either must not silently move the other.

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
`--input` as a *fill* for the unchecked track, not a border — a pattern we
inherited rather than designed. Because our `--input` is the same mid-grey as
`--input-border` rather than a pale hairline, the track renders visibly
grey instead of a faint neutral tone. This is deliberate, not a bug to
correct: a track is a control boundary in its own right, and it needs the
same 3:1 to be perceivable. Anyone diffing this component against upstream
shadcn documentation will notice the track reads darker than they expect;
that difference is the point.

**Wiki page this feeds:** Design-System.md
