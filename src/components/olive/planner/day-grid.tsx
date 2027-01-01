import { useFormatter, useTranslations } from 'next-intl'
import { Card } from '@/components/ui/card'
import type { PlannerView } from '@/server/queries/planner'
import { PlannerEventCard } from './event-card'
import { NowLine } from './now-line'

/**
 * The design's `.day-events` background — a diagonal hatch painted from
 * `--planner-stripe`, not a solid fill. `screens.css`'s own rule is
 * `repeating-linear-gradient(135deg, rgba(214,222,231,0.20) 0,
 * rgba(214,222,231,0.20) 1px, transparent 1px, transparent 11px)`; this is
 * that rule verbatim with the literal swapped for the token, so the pattern
 * repaints itself in the dark theme's own value rather than staying the
 * light theme's grey.
 *
 * Set as `backgroundImage`, not `background`, and only ever in inline
 * `style` — never as a Tailwind `bg-[...]` class sitting next to another
 * `bg-*` class on the same element. `cn()` is `twMerge(clsx(...))`, and
 * `background` is a shorthand: a class built from it resets
 * `background-color` to its initial value even when `twMerge` decides the
 * two utilities don't conflict and keeps both. This box paints no
 * `background-color` of its own for exactly that reason — the card
 * underneath already supplies one, and the hatch is meant to sit on top of
 * it, not replace it.
 */
const HATCH_BACKGROUND_IMAGE =
  'repeating-linear-gradient(135deg, var(--planner-stripe) 0, var(--planner-stripe) 1px, transparent 1px, transparent 11px)'

/**
 * The day grid: an hour gutter at the start of the line and a column of event cards
 * beside it, both read straight off `PlannerView` — no arithmetic of its
 * own beyond the one CSS inset every absolutely-positioned child needs to
 * agree on.
 *
 * `data-day-events` carries the design's own `.day-events` padding, `6px
 * 8px 16px 52px` (`screens.css`), but that padding does nothing for any
 * child positioned with `top`/`insetInlineStart` in pixels or percent: a CSS
 * containing block for an absolutely-positioned descendant is the
 * ancestor's *padding* box, so percentage and pixel offsets on that
 * descendant are already measured from the padding edge — the same edge
 * the padding itself would otherwise indent content from. Every child here
 * is absolutely positioned (hour labels, the event lane, the now-line), so
 * the padding is carried for fidelity to the source rule and reserves
 * nothing this component leans on; each child instead states its own inset
 * explicitly, the same way the design's own `.hour` (`left: 4px; width:
 * 44px`) and `.event` (`left: 52px; right: 10px`) do.
 *
 * The event lane is a second absolutely-positioned box, inset `left: 52,
 * right: 10` to match `.event`'s own rule, `top: 0, bottom: 0` rather than
 * the container's own `6`/`16` padding — nothing pins an event's `topPx` to
 * the padding box's padding-top, and `PlannerEvent.topPx` already carries
 * `layoutDayEvents`' own half-gap offset (5px on this grid's 10px gap), not
 * a second, independent one. Every `PlannerEventCard`'s
 * `insetInlineStart`/`width` is a
 * percentage of *this* box, which is what makes `.event`'s fixed-pixel
 * inset and `PlannerEventCard`'s percentage split agree: the lane's own
 * width, not the day column's full width, is the 100% a percentage divides.
 * `NowLine` is not inside this lane — it renders its own `start-2 end-2`
 * inset (8px each side) as a sibling of the lane, spanning past the hour
 * gutter the way the design's `.now-line` (`left: 8px; right: 8px`,
 * relative to `.day-events` itself) does.
 */
export function PlannerDayGrid({ view }: { view: PlannerView }) {
  const t = useTranslations('planner')
  const format = useFormatter()
  const { startsAt, hours, dayEvents, nowLine, gridHeightPx } = view

  return (
    <Card>
      <h2 className="mb-4 text-[10px] font-bold uppercase tracking-[1.8px] text-muted-foreground">
        {format.dateTime(new Date(startsAt), 'day')}
      </h2>
      {dayEvents.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted-foreground">{t('emptyDay')}</p>
      ) : (
        <div
          data-day-events
          className="relative rounded-md"
          style={{
            height: gridHeightPx,
            paddingBlock: '6px 16px',
            paddingInline: '52px 8px',
            backgroundImage: HATCH_BACKGROUND_IMAGE,
          }}
        >
          {hours.map((hour) => (
            <div
              key={hour.at}
              className="absolute text-end text-[10px] font-bold tracking-[0.3px] text-accent-blue-strong"
              style={{ top: hour.topPx + 4, insetInlineStart: 4, width: 44 }}
            >
              {format.dateTime(new Date(hour.at), 'hour')}
            </div>
          ))}
          <div
            className="absolute"
            style={{ top: 0, bottom: 0, insetInlineStart: 52, insetInlineEnd: 10 }}
          >
            {dayEvents.map((event) => (
              <PlannerEventCard key={event.id} event={event} />
            ))}
          </div>
          {nowLine && <NowLine topPx={nowLine.topPx} at={nowLine.at} />}
        </div>
      )}
    </Card>
  )
}
