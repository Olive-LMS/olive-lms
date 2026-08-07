# Design System

Olive's visual language is token-driven. Every colour, radius, and shadow
is a CSS custom property in `src/app/theme.css`; shadcn/ui components read
them through semantic names wired up in `src/app/globals.css`, so they
render as Olive without being forked.

Browse everything live at `/design-system` — every colour token, every
`Button` and `Badge` variant, all 50 icons, and both brand illustrations,
rendered together on one page, in both themes.

## Rules

1. **Never hard-code a colour in a component.** Add or use a token. A hex
   value in a component is a review defect, and `src/app/theme.test.ts`
   pins the brand values so drift fails the test suite.
2. **Reach for semantic tokens, not raw palette tokens, behind text.**
   `--primary`, `--secondary`, `--accent`, and `--destructive` (each paired
   with its own `-foreground` value) are checked to clear WCAG AA. The raw
   palette — `--olive`, `--olive-mint`, `--accent-red`, `--accent-blue`,
   and the rest — is transcribed verbatim from the design handoff and is
   for fills, rails, dots, and badges that carry no text of their own;
   several of those raw values fail AA once text sits directly on them.
3. **Icons come from `@/components/olive/icon`**, never from
   `lucide-react` directly.
4. **New shadcn components inherit the theme automatically.** Style them
   with Tailwind utilities that resolve through the token layer
   (`bg-primary`, `text-muted-foreground`, `rounded-lg`) rather than a
   literal colour, and they arrive Olive-styled with no extra work. The
   radius scale is derived end to end from `--radius`
   (8/12/16/20/24/28/32/40px for `rounded-xs` through `rounded-4xl`), so a
   Dialog or Input added later sits at the same visual scale as a Card
   rather than a tighter one.
5. **Contrast is not only about text.** Anything a user has to perceive
   that is not text — a focus indicator, the edge of a control — needs
   3:1 under WCAG 1.4.11, and the automated accessibility scan does not
   check it (axe's `color-contrast` rule evaluates text only). Use
   `--input-border` for a control boundary; `--border` is a decorative
   hairline with no contrast floor. `src/app/theme.contrast.test.ts`
   recomputes every ratio from `theme.css` in both themes and fails the
   suite when a pair drops below its threshold.

## Tokens

Brand values live in `:root`; the dark palette lives in `.dark`, on the
same custom-property names, activated by adding the `dark` class to an
ancestor element. The dark palette is authored rather than derived — the
handoff design is light-only, so every dark value was chosen to hold
usable contrast on a dark surface. `--primary` in particular is
deliberately lighter under `.dark` than under `:root`.

## Components

`Button`, `Badge`, and `Card` are shadcn/ui components under
`src/components/ui/`, built by hand from the shadcn reference source — so
the project's pinned dependency versions and `components.json` conventions
stay intact — rather than generated fresh by the shadcn CLI.

`Button` has six variants, each a distinct emphasis level rather than an
interchangeable skin: `olive` (primary call-to-action), `mint` (secondary,
paired next to an `olive` action), `default` (neutral, filled), `outline`
(neutral, bordered), `ghost` (lowest emphasis, e.g. "Cancel"), and
`destructive` (irreversible actions). `Badge` has eight variants — one per
pill colour in the design — read conventionally as status: `green`
complete, `red` error or overdue, `yellow` pending, `blue` informational,
`mint` a lighter positive state, `dark`/`grey` neutral, `default` no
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

`CardTitle` renders an `<h3>` unless you pass `level`. Which level is
right depends on where the card sits in the page's outline, not on the
component: cards that are the first tier under a page's `<h1>` need
`level={2}`, or the document skips a heading level.

## Icons

```tsx
import { Icon } from '@/components/olive/icon'

<Icon name="graduate" />                          // 20px, stroke 1.8 — Olive's defaults
<Icon name="bell" aria-label="Notifications" />    // labelled, role="img"
```

`lucide-react` defaults to 24px at stroke 2; the wrapper corrects both,
once, so no call site carries its own size/stroke pair to keep in sync
with the other 49. An icon with no accessible name renders
`aria-hidden="true"`; naming it with `aria-label` drops that and adds
`role="img"` instead.

## Illustrations

`CourseSummit` and `CourseStart`, from
`src/components/olive/illustrations/`, are brand assets, not icons —
multi-colour SVGs rendering at 48–140px that mark the two ends of the
course-journey track. They are the only hand-authored SVGs in the
repository and deliberately sit outside the icon layer; adding a third is
a decision, not a continuation of a pattern.
