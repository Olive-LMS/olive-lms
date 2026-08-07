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
