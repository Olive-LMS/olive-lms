import { cn } from '@/lib/utils'

/**
 * The dashed ring's border colour per tone. Neither reproduces the source
 * design's literal value directly.
 *
 * `tone="default"` is `border: 3px dashed var(--olive-pale)` in the design.
 * `--olive-pale` (#E6F5EE) and this codebase's semantic `--accent` share the
 * exact same light-mode hex, so swapping the literal token for `--accent`
 * changes nothing today — but `--accent` is the token `.dark` redefines
 * (`#1E2E27`), while `--olive-pale` is brand-fixed and carries no `.dark`
 * value at all. Left as the literal token, this ring would stay a pale mint
 * ring forever, on a card that has gone dark around it. `border-accent`
 * resolves correctly in both themes with no `dark:` variant, the same
 * reasoning `course-journey.tsx` already applies to its `available` node.
 *
 * `tone="yellow"` is `border-color: var(--accent-yellow)` in the design —
 * the same raw yellow the journey's `current` node rejects for the same
 * reason: `--accent-yellow` is a fills-only decorative token with no
 * `.dark` value of its own. This is a border, not a fill sitting under text,
 * so the contrast floor that sinks the journey's node here (a numeral read
 * against a pale composited fill) does not apply the same way — but the
 * token still is not theme-aware, and `--pill-yellow` already is the exact
 * same colour, self-contained, and used everywhere else in this codebase a
 * yellow accent needs to survive `.dark` unchanged.
 */
const TONE_BORDER = {
  default: 'border-accent',
  yellow: 'border-pill-yellow',
} as const

export type ScoreRingTone = keyof typeof TONE_BORDER

/**
 * The 76px dashed ring above a course's grade or status. `role="group"`
 * with `aria-label={label}` so a screen reader announces the value and what
 * it means together — "B+", read alone, says nothing about which of a
 * course's several figures it is.
 *
 * The ring's own fill is `bg-card`, not the design's literal `background:
 * #fff`: `--card` is `#FFFFFF` in the light theme — the substitution changes
 * nothing there — but it is the token `.dark` redefines to `#171A21`, while
 * a literal white fill would stay white on a card that has gone dark around
 * it. The same reasoning as the border-colour substitutions above, applied
 * to the one remaining literal colour in the design's rule.
 *
 * The value renders at a single size regardless of how long it is. The
 * source design does not: its own two instances hand-tune the value's
 * `font-size` per string ("B+" at 18px, "In-progress" at 14px) rather than
 * deriving it from anything `ScoreRing` could read from its props — nothing
 * about a two-character grade letter or an eleven-character status word
 * distinguishes itself in the `value: string` this component actually
 * receives. Guessing a length threshold to swap sizes would be a fragile
 * heuristic standing in for information the caller has and this component
 * does not; `text-center` lets a longer value wrap onto a second line
 * inside the circle instead.
 */
export function ScoreRing({
  value,
  label,
  tone = 'default',
}: {
  value: string
  label: string
  tone?: ScoreRingTone
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'flex size-[76px] shrink-0 flex-col items-center justify-center rounded-full',
        'border-[3px] border-dashed bg-card px-2 text-center',
        TONE_BORDER[tone],
      )}
    >
      {/* `auto`, or a page that reads from right to left draws "B+" as "+B". */}
      <span dir="auto" className="text-lg font-bold leading-tight text-foreground">
        {value}
      </span>
      <span className="mt-1 inline-flex items-center rounded-full bg-accent-navy px-2 py-[3px] text-[9px] font-bold text-white">
        {label}
      </span>
    </div>
  )
}
