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
 * at all disappears. A zero-length event keeps `gapPx` of height, because an
 * event nobody can see is indistinguishable from an event nobody scheduled.
 */
export function layoutDayEvents(
  events: readonly CalendarEvent[],
  window: DayWindow,
): PositionedEvent[] {
  const dayMs = Date.parse(window.dayStartsAt)
  const windowStart = dayMs + window.startHour * HOUR_MS
  const windowEnd = dayMs + (window.endHour + 1) * HOUR_MS

  const spans: Span[] = []
  for (const event of events) {
    const start = Math.max(Date.parse(event.startsAt), windowStart)
    const end = Math.min(Date.parse(event.endsAt), windowEnd)
    // `end < start` means no overlap at all. `end === start` is either a
    // zero-length event inside the window or one touching an edge; both keep
    // their place, and the minimum height below makes them visible.
    if (end < start) continue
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
      const rawTop = ((span.start - windowStart) / HOUR_MS) * window.hourPx
      const rawHeight = ((span.end - span.start) / HOUR_MS) * window.hourPx
      positioned.push({
        id: span.id,
        topPx: rawTop + window.gapPx / 2,
        heightPx: Math.max(window.gapPx, rawHeight - window.gapPx),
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
