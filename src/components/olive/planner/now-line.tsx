import { useFormatter } from 'next-intl'

/**
 * The current-time marker on the planner's hour grid: a red pill carrying
 * the time, a dot, and a dashed rule spanning the rest of the day column —
 * one row, positioned entirely by the single `topPx` `deriveNowLine`
 * (`src/server/derive/day-layout.ts`) computes.
 *
 * Painted on `--destructive`, not the source design's own `--accent-red`
 * (`.now-line .label`/`.ln`/`.dot` in `screens.css`): the pill carries text
 * (the time), and `--accent-red` is reserved for non-text use — dots,
 * rails, badges without a glyph of their own — per `theme.css`'s comment on
 * the pair. `--destructive` is the shade cut specifically so the same red
 * can sit behind text at AA; see `docs/notes/planner-grades-notifications.md`
 * for the measured ratio.
 *
 * Not `aria-hidden`: this label is the only place the current time is drawn
 * anywhere on the screen, so hiding it would remove a fact from the page,
 * not just a decoration.
 *
 * `left-2`/`right-2` (8px) is the design's own `.now-line` inset; the dot
 * (`h-2.5 w-2.5` = 10px) and the dashed rule (`border-t border-dashed`, 1px)
 * are its `.dot`/`.ln` values too. The 8px gap between the pill and the dot
 * (`mr-2`) has no design rule to take a number from — the mock never nests
 * the time label inside `.now-line` at all; see the deviation entry in
 * `docs/notes/planner-grades-notifications.md`. It reuses the row's own
 * 8px inset rather than inventing an unrelated figure.
 *
 * The pill's own padding (`py-1 px-2.5` = 4px/10px) comes from the inline
 * style on the mock's actual time-label `div` (`screens-more.jsx`), not
 * from `.now-line .label`'s `padding: 3px 8px` in `screens.css` — that
 * class is declared but never attached to any element the mock renders,
 * so it paints nothing and is not the rule to read a number from.
 */
export function NowLine({ topPx, at }: { topPx: number; at: string }) {
  const format = useFormatter()
  return (
    <div
      className="pointer-events-none absolute left-2 right-2 flex items-center"
      style={{ top: topPx }}
    >
      <span className="mr-2 shrink-0 rounded-full bg-destructive px-2.5 py-1 text-[11px] font-bold text-destructive-foreground">
        {format.dateTime(new Date(at), 'time')}
      </span>
      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-destructive" />
      <span className="h-0 flex-1 border-t border-dashed border-destructive" />
    </div>
  )
}
