import type { CalendarEvent } from '@/fixtures/types'

const HOUR_MS = 3_600_000

export type DayWindow = {
  /** UTC midnight of the day being viewed. */
  dayStartsAt: string
  /** First labelled hour, inclusive. */
  startHour: number
  /** Last labelled hour, inclusive — the window runs to `endHour + 1`. */
  endHour: number
  hourPx: number
  /** Vertical breathing room between stacked events, split evenly top and bottom. */
  gapPx: number
}

export type PositionedEvent = {
  id: string
  topPx: number
  heightPx: number
  /** Which column within this event's overlap group. */
  column: number
  /** How many columns that group needs. Shared by every event in the group. */
  columnCount: number
}

type Span = { id: string; start: number; end: number }

/**
 * Where one day's events sit on an hour grid, and how they share the width
 * when they collide.
 *
 * Overlap grouping is transitive: A overlapping B and B overlapping C puts
 * all three in one group even when A and C never touch. Getting this wrong is
 * not a cosmetic error — C would take a group of its own, report a column
 * count of one, render full width, and paint straight through B. Every event
 * in a group reports the group's column count so their widths agree.
 *
 * Events are clamped to the window rather than dropped, so a lecture that
 * began before the grid does is still visible; only an event with no overlap
 * at all disappears — including one clamped down to a single instant that
 * only touches the window's edge, which is not the same thing as a
 * genuinely zero-length event scheduled inside it.
 *
 * An event whose `startsAt` or `endsAt` cannot be parsed is dropped the same
 * way one entirely outside the window is, never rendered at `NaN`.
 * `Date.parse` returns `NaN` for input it cannot read, and every ordering
 * comparison against `NaN` — including the `end < start` drop check below —
 * evaluates to `false`, so a malformed row would otherwise slide past that
 * check and reach the caller with `NaN` geometry instead of being treated as
 * no overlap. It has to be caught by testing for finiteness explicitly.
 *
 * The window itself is checked the same way: if `grid.dayStartsAt` cannot be
 * parsed, `windowStart`/`windowEnd` are `NaN`, and `Math.max`/`Math.min`
 * against a `NaN` bound produce `NaN` regardless of how well-formed the
 * event's own dates are — every event, not just a malformed one, would
 * otherwise come back with `NaN` geometry. A window whose arithmetic does
 * not resolve yields no events at all, the same answer `deriveNowLine` gives
 * for the same input.
 *
 * Height has a floor of `gapPx`: any event whose duration would render
 * shorter than twice the gap — under fifteen minutes on a grid running
 * eighty pixels per hour with a ten-pixel gap, and scaling with whatever
 * `hourPx`/`gapPx` the caller passes — is drawn at that floor instead of to
 * scale, so it stays legible instead of shrinking to a sliver. Two such
 * short events stacked in the same column can end up close enough to
 * visually overlap by a few pixels; that trade is deliberate, because an
 * event drawn too small to read is a worse failure than two legible events
 * touching.
 */
export function layoutDayEvents(
  events: readonly CalendarEvent[],
  grid: DayWindow,
): PositionedEvent[] {
  const dayMs = Date.parse(grid.dayStartsAt)
  const windowStart = dayMs + grid.startHour * HOUR_MS
  const windowEnd = dayMs + (grid.endHour + 1) * HOUR_MS
  // A window whose day cannot be parsed has no finite bounds to clamp
  // against, so every event would otherwise come back with NaN geometry
  // rather than none at all.
  if (!Number.isFinite(windowStart) || !Number.isFinite(windowEnd)) return []

  const spans: Span[] = []
  for (const event of events) {
    const rawStart = Date.parse(event.startsAt)
    const rawEnd = Date.parse(event.endsAt)
    // NaN compares false against everything, so a malformed date has to be
    // caught here explicitly — the drop check below would never fire for it.
    if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd)) continue
    const start = Math.max(rawStart, windowStart)
    const end = Math.min(rawEnd, windowEnd)
    // `end < start` means no overlap at all. Clamping can also collapse a
    // positive-length event down to a single instant — one that finishes
    // exactly as the window opens, or starts exactly as it closes — and that
    // instant is not an overlap either, just a touch at the edge. A
    // genuinely zero-length event has nothing to clamp, so `rawEnd >
    // rawStart` is what tells the two apart.
    if (end < start) continue
    if (end === start && rawEnd > rawStart) continue
    spans.push({ id: event.id, start, end })
  }

  spans.sort((a, b) => a.start - b.start || b.end - a.end)

  const positioned: PositionedEvent[] = []
  let group: Span[] = []
  let groupEnd = -Infinity

  const flush = () => {
    if (group.length === 0) return
    // Greedy column assignment: reuse the first column whose last event has
    // already finished, otherwise open a new one.
    const columnEnds: number[] = []
    const assigned = group.map((span) => {
      let column = columnEnds.findIndex((end) => end <= span.start)
      if (column === -1) column = columnEnds.length
      columnEnds[column] = span.end
      return { span, column }
    })
    for (const { span, column } of assigned) {
      const rawTop = ((span.start - windowStart) / HOUR_MS) * grid.hourPx
      const rawHeight = ((span.end - span.start) / HOUR_MS) * grid.hourPx
      positioned.push({
        id: span.id,
        topPx: rawTop + grid.gapPx / 2,
        heightPx: Math.max(grid.gapPx, rawHeight - grid.gapPx),
        column,
        columnCount: columnEnds.length,
      })
    }
    group = []
    groupEnd = -Infinity
  }

  for (const span of spans) {
    if (span.start >= groupEnd) flush()
    group.push(span)
    groupEnd = Math.max(groupEnd, span.end)
  }
  flush()

  return positioned
}

/**
 * Where the current-time marker sits, or null when `now` is not on the grid.
 *
 * Null matters more than the number: the source design hardcodes the marker
 * at 12:30 in both its markup and its stylesheet, so it draws a "now" line on
 * every day a reader navigates to, including next Tuesday. Both fields are
 * read through `getUTC*` accessors — a marker positioned from local time
 * would sit at a different height depending on where the page rendered.
 *
 * The grid's opening and closing instants both carry a marker: `nowMs`
 * exactly equal to `windowStart` or `windowEnd` is inside the range, not
 * outside it. This is deliberately different from `layoutDayEvents`, which
 * drops an event clamped down to a single instant at either edge — a marker
 * has no duration to clamp in the first place, so there is no "touch versus
 * overlap" distinction to make; the instant it names is on the grid or it
 * isn't, and 08:00/19:00 genuinely are.
 *
 * `now` or `grid.dayStartsAt` failing to parse must not draw a marker
 * either. `Date.parse` returns `NaN` for input it cannot read, and every
 * comparison against `NaN` — including the range check below — evaluates to
 * `false`, so a guard written only as the range check would silently let
 * unparseable input through and place a marker at `NaN`px next to a
 * `NaN:NaN` label. All three values the range check depends on — `nowMs`,
 * `windowStart`, `windowEnd` — are checked for finiteness first.
 */
export function deriveNowLine(
  now: string,
  grid: DayWindow,
): { topPx: number; timeLabel: string } | null {
  const dayMs = Date.parse(grid.dayStartsAt)
  const nowMs = Date.parse(now)
  const windowStart = dayMs + grid.startHour * HOUR_MS
  const windowEnd = dayMs + (grid.endHour + 1) * HOUR_MS
  if (!Number.isFinite(nowMs) || !Number.isFinite(windowStart) || !Number.isFinite(windowEnd)) {
    return null
  }
  if (nowMs < windowStart || nowMs > windowEnd) return null

  const current = new Date(now)
  const hours = String(current.getUTCHours()).padStart(2, '0')
  const minutes = String(current.getUTCMinutes()).padStart(2, '0')

  return {
    topPx: ((nowMs - windowStart) / HOUR_MS) * grid.hourPx,
    timeLabel: `${hours}:${minutes}`,
  }
}
