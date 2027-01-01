import Link from 'next/link'
import { useFormatter, useTranslations } from 'next-intl'
import { Icon } from '@/components/olive/icon'
import { AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { GradeItemView, GradeWeekView } from '@/server/derive/grade-weeks'

const EM_DASH = '—'

const COLUMNS = ['item', 'grade', 'range', 'percentage', 'status', 'weight', 'feedback'] as const

/** `84.5` → `85%`. */
const percent = (format: ReturnType<typeof useFormatter>, outOf100: number) =>
  format.number(Math.round(outOf100) / 100, { style: 'percent' })

/**
 * Cell padding shared by every header and data cell: the design's `10px 8px`
 * (`.grade-table th, .grade-table td`), widened to `14px` (`padding-left`/
 * `padding-right`) on whichever cell actually sits first or last in its row
 * — the design's own `:first-child`/`:last-child` overrides. `first:`/
 * `last:` key off DOM position among siblings, so this one class works for
 * both the mapped header row and the hand-written data row below it.
 */
const CELL_PAD = 'py-2.5 px-2 first:pl-3.5 last:pr-3.5'

const TH_CLASS = cn(CELL_PAD, 'h-auto bg-muted text-[11px] font-bold text-muted-foreground')
const TD_CLASS = cn(CELL_PAD, 'bg-card text-xs text-foreground')

/**
 * The stable id this component's own `AccordionItem` registers under a
 * shared `Accordion` root — exported so a caller assembling that root's
 * `value`/`defaultValue` (`GradesPage`), or a test standing one up around
 * this component in isolation, agrees with `GradeWeek` on the same string
 * rather than guessing its shape.
 */
export function gradeWeekAccordionValue(weekNumber: number): string {
  return `week-${weekNumber}`
}

/**
 * The week header's own pass verdict: the design's `.badge-pass` — a filled
 * circle carrying a check or cross, then the word itself. Renders nothing at
 * all when `isPassing` is null, the same way an ungraded week carries no
 * verdict yet to show rather than a placeholder third state.
 *
 * The word is `text-foreground`, not `--primary`/`--destructive` the way the
 * circle's fill is. This is the design's own cascade, not a stylistic
 * choice: `.grade-table .badge-pass`'s green text rule is scoped to
 * `.grade-table` — the item rows — and this header's own `.badge-pass` sits
 * inside `.right`, outside `.grade-table` entirely, so it never matches that
 * selector and inherits `.right`'s own plain `color: var(--ink)` instead.
 * It also has to be `--foreground` on contrast grounds independent of that:
 * measured against this component's own two possible container backgrounds,
 * `--primary` is 4.31:1 on `--muted` and 3.63:1 on `--border`, and
 * `--destructive` is 3.94:1 on `--border` — all under the 4.5:1 WCAG AA text
 * floor, and week 3 opens by default, so the worst of those would have
 * painted on first load. `theme.css` carries this exact warning beside
 * `--primary`'s own definition: it is a fill token, and text needs
 * `--primary-strong` instead. The circle itself stays `--primary`/
 * `--destructive` because a filled icon is a non-text UI indicator under
 * WCAG 1.4.11, which only needs 3:1 — both tokens clear that against both
 * backgrounds, audited directly in `theme.contrast.test.ts`'s "grade week
 * verdict badge" block rather than asserted here and left to drift.
 */
function WeekVerdict({ isPassing }: { isPassing: boolean | null }) {
  const t = useTranslations('grades.week')
  if (isPassing === null) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-bold text-foreground">
      <span
        aria-hidden="true"
        className={cn(
          'grid size-[22px] shrink-0 place-items-center rounded-full',
          isPassing
            ? 'bg-primary text-primary-foreground'
            : 'bg-destructive text-destructive-foreground',
        )}
      >
        <Icon name={isPassing ? 'check' : 'x'} size={12} strokeWidth={3} />
      </span>
      {t(isPassing ? 'passed' : 'notPassed')}
    </span>
  )
}

/**
 * An item row's own verdict: icon and colour only, with the word carried in
 * an `aria-label` rather than painted as a second line of visible text. The
 * design repeats "Passed" in every graded row underneath a week header that
 * already states the same word once for the whole week; reproducing that
 * literally fills a multi-item week with the identical word down its own
 * Status column, and reading the table cell by cell — sighted or by screen
 * reader — cannot tell "this item passed" from "this item's week passed"
 * apart by the word alone. The chip stays the fact's only visible carrier;
 * `aria-label` gives assistive technology the same word without adding a
 * second on-page copy of it. The fill itself is the same non-text 3:1 case
 * `WeekVerdict`'s own circle is, audited alongside it.
 *
 * `role="img"` is what makes the `aria-label` legal here, not decoration:
 * a bare `span` carries the implicit ARIA role `generic`, which the ARIA
 * spec excludes from name calculation altogether, so `aria-label` on one is
 * prohibited outright — axe's `aria-prohibited-attr` rule catches exactly
 * this, on exactly this element, in a real browser; nothing under jsdom
 * evaluates ARIA role/attribute legality, so no unit test could have. `img`
 * is the smallest role that both accepts a label and fits what the chip
 * actually is: a small painted icon standing in for a word, the same
 * reasoning a `role="img"` `<span>` icon carries anywhere else one replaces
 * an `<img>` with no bitmap behind it.
 */
function ItemVerdict({ isPassing }: { isPassing: boolean | null }) {
  const t = useTranslations('grades.week')
  if (isPassing === null) return <span>{EM_DASH}</span>
  return (
    <span
      role="img"
      aria-label={t(isPassing ? 'passed' : 'notPassed')}
      className={cn(
        'grid size-[18px] place-items-center rounded-full',
        isPassing
          ? 'bg-primary text-primary-foreground'
          : 'bg-destructive text-destructive-foreground',
      )}
    >
      <Icon name={isPassing ? 'check' : 'x'} size={10} strokeWidth={3.5} />
    </span>
  )
}

function GradeItemRow({ item, handInHref }: { item: GradeItemView; handInHref?: string }) {
  const t = useTranslations('grades.week')
  const format = useFormatter()
  return (
    <TableRow>
      <TableCell className={TD_CLASS}>
        {handInHref ? (
          <Link href={handInHref} className="font-bold text-primary-strong underline">
            {item.name}
          </Link>
        ) : (
          item.name
        )}
      </TableCell>
      <TableCell className={TD_CLASS}>
        {item.points === null ? t('ungraded') : format.number(item.points)}
      </TableCell>
      <TableCell className={TD_CLASS}>{t('range', { possible: item.pointsPossible })}</TableCell>
      <TableCell className={TD_CLASS}>
        {item.percent === null ? EM_DASH : percent(format, item.percent)}
      </TableCell>
      <TableCell className={TD_CLASS}>
        <ItemVerdict isPassing={item.isPassing} />
      </TableCell>
      <TableCell className={TD_CLASS}>
        {format.number(item.weight / 100, { style: 'percent', maximumFractionDigits: 2 })}
      </TableCell>
      <TableCell className={TD_CLASS}>{item.feedback ?? EM_DASH}</TableCell>
    </TableRow>
  )
}

/**
 * One week of the gradebook: a disclosure trigger naming the week and its
 * verdict, opening onto a table of that week's graded items.
 *
 * Renders a single `AccordionItem` meant to sit inside a caller-provided,
 * shared `Accordion type="multiple"` root — it does not stand up a root of
 * its own. A private `Accordion` per week would render correctly but breaks
 * keyboard navigation: Radix's roving tabindex, the
 * ARIA APG accordion pattern's `ArrowUp`/`ArrowDown`/`Home`/`End` behaviour
 * across a set of headers, only works within one shared root. Five private
 * roots would leave every week's trigger reachable only by `Tab`, with the arrow
 * keys and `Home`/`End` all inert — a real-browser-only failure mode, since
 * the unit suite cannot exercise Radix's keyboard wiring at all.
 * `gradeWeekAccordionValue` is exported so `GradesPage` can build that
 * shared root's `defaultValue`, and so this component's own test can stand
 * up the same minimal root around it — required regardless, since Radix's
 * `AccordionItem` throws outside an `Accordion` ancestor.
 *
 * The container's radius is the design's `var(--r-lg)` (16px on its own
 * ladder) — this app's `rounded-md`, not its own `rounded-lg` (20px), the
 * same re-derivation `LessonCard` and `NotificationRow` already carry out for
 * the same token name. The open/closed background pair is the design's own
 * inline override on `GradesScreen` (`#DDE2E8` open, `var(--bg-panel-2)`
 * closed) rather than `.grade-week`'s plain `#ECEFF3` — `#DDE2E8` has no
 * token of its own and is closest to `--border` (`#E4E4EB`); `--bg-panel-2`
 * (`#F4F6F8`) has no token either and is closest to `--muted` (`#F6F8FA`),
 * the same token this file also uses for the table header row, whose real
 * `--bg-panel` (`#F6F8FA`) matches it exactly. The shared `Accordion`'s own
 * default `border-b border-border` divider is cancelled (`border-b-0`)
 * regardless of position: `.grade-week` is an independently rounded, gapped
 * card in the design, not a seam in one connected list, so every item needs
 * the cancellation the primitive's own `last:border-b-0` only gives the
 * final one.
 *
 * The table's own radius is a literal `10px`, not one of the design's
 * `--r-*` tokens, and 10px has no step on this app's radius ladder (8, 12,
 * 16, 20, 24) — written as an arbitrary value rather than rounded to
 * whichever step sits nearest, the same choice `ContinueStrip` and
 * `CourseListRow` already make for their own off-ladder literals.
 */
export function GradeWeek({
  week,
  handInHrefs = {},
}: {
  week: GradeWeekView
  /** By item id, for the items work is handed in for. */
  handInHrefs?: Record<string, string>
}) {
  const t = useTranslations('grades.week')
  const format = useFormatter()
  const value = gradeWeekAccordionValue(week.weekNumber)

  return (
    <AccordionItem
      value={value}
      className="rounded-md border-b-0 bg-muted px-[18px] py-3 data-[state=open]:bg-border"
    >
      <AccordionTrigger className="gap-2.5 py-0 text-sm font-bold text-foreground [&>svg]:order-first">
        <span>{t('title', { number: week.weekNumber })}</span>
        <span className="ml-auto flex shrink-0 items-center gap-3.5">
          <span className="text-[13px] font-bold text-foreground">
            {week.percent === null ? EM_DASH : percent(format, week.percent)}
          </span>
          <WeekVerdict isPassing={week.isPassing} />
        </span>
      </AccordionTrigger>
      {week.items.length > 0 && (
        <AccordionContent>
          <Table className="mt-2.5 overflow-hidden rounded-[10px]">
            <TableHeader>
              <TableRow>
                {COLUMNS.map((column) => (
                  <TableHead key={column} className={TH_CLASS}>
                    {t(`columns.${column}`)}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {week.items.map((item) => (
                <GradeItemRow key={item.id} item={item} handInHref={handInHrefs[item.id]} />
              ))}
            </TableBody>
          </Table>
        </AccordionContent>
      )}
    </AccordionItem>
  )
}
