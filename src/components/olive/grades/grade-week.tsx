import { Icon } from '@/components/olive/icon'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { GradeItemView, GradeWeekView } from '@/server/derive/grade-weeks'

const EM_DASH = '—'

const COLUMNS = ['Grade item', 'Grade', 'Range', 'Percentage', 'Status', 'Weightage', 'Feedback'] as const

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
 * The week header's own pass verdict: the design's `.badge-pass` — a filled
 * circle carrying a check or cross, then the word itself. Renders nothing at
 * all when `isPassing` is null, the same way an ungraded week carries no
 * verdict yet to show rather than a placeholder third state. `--primary`/
 * `--destructive` are the pairing `ScoreRing` and `ProgressChain` already use
 * for pass/fail on this same screen.
 */
function WeekVerdict({ isPassing }: { isPassing: boolean | null }) {
  if (isPassing === null) return null
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 text-[13px] font-bold',
        isPassing ? 'text-primary' : 'text-destructive',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'grid size-[22px] shrink-0 place-items-center rounded-full',
          isPassing ? 'bg-primary text-primary-foreground' : 'bg-destructive text-destructive-foreground',
        )}
      >
        <Icon name={isPassing ? 'check' : 'x'} size={12} strokeWidth={3} />
      </span>
      {isPassing ? 'Passed' : 'Not passed'}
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
 * second on-page copy of it.
 */
function ItemVerdict({ isPassing }: { isPassing: boolean | null }) {
  if (isPassing === null) return <span>{EM_DASH}</span>
  return (
    <span
      aria-label={isPassing ? 'Passed' : 'Not passed'}
      className={cn(
        'grid size-[18px] place-items-center rounded-full',
        isPassing ? 'bg-primary text-primary-foreground' : 'bg-destructive text-destructive-foreground',
      )}
    >
      <Icon name={isPassing ? 'check' : 'x'} size={10} strokeWidth={3.5} />
    </span>
  )
}

/**
 * An item's own percentage keeps one decimal place rather than rounding to a
 * whole percent the way the week header does. `GradeItemView.percent`'s own
 * doc comment leaves rounding to the caller, and the trigger's rounding is a
 * header-specific choice — "the rounded percentage" names the trigger
 * specifically, not this table. Keeping the extra digit here is not only
 * more precise; it keeps a single-item week's row from restating the exact
 * string its own week header already shows a few pixels above it, which for
 * a whole-number score like this file's own default fixture (95% on both
 * counts, unrounded) would otherwise put two matching, ambiguous "95%"s on
 * the same screen.
 */
function GradeItemRow({ item }: { item: GradeItemView }) {
  return (
    <TableRow>
      <TableCell className={TD_CLASS}>{item.name}</TableCell>
      <TableCell className={TD_CLASS}>{item.points === null ? 'Not yet graded' : item.points}</TableCell>
      <TableCell className={TD_CLASS}>{item.rangeLabel}</TableCell>
      <TableCell className={TD_CLASS}>
        {item.percent === null ? EM_DASH : `${item.percent.toFixed(1)}%`}
      </TableCell>
      <TableCell className={TD_CLASS}>
        <ItemVerdict isPassing={item.isPassing} />
      </TableCell>
      <TableCell className={TD_CLASS}>{item.weightLabel}</TableCell>
      <TableCell className={TD_CLASS}>{item.feedback ?? EM_DASH}</TableCell>
    </TableRow>
  )
}

/**
 * One week of the gradebook: a disclosure trigger naming the week and its
 * verdict, opening onto a table of that week's graded items.
 *
 * Wraps its own single-item `Accordion`, the same self-contained pattern
 * `CourseListRow` already establishes for a list whose rows each need
 * independent open/closed state — the gradebook page renders one `GradeWeek`
 * per week with no shared state between them, so there is no outer
 * controller for this component to plug into instead.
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
 * `--bg-panel` (`#F6F8FA`) matches it exactly.
 *
 * The table's own radius is a literal `10px`, not one of the design's
 * `--r-*` tokens, and 10px has no step on this app's radius ladder (8, 12,
 * 16, 20, 24) — written as an arbitrary value rather than rounded to
 * whichever step sits nearest, the same choice `ContinueStrip` and
 * `CourseListRow` already make for their own off-ladder literals.
 */
export function GradeWeek({
  week,
  defaultOpen = false,
}: {
  week: GradeWeekView
  defaultOpen?: boolean
}) {
  const value = `week-${week.weekNumber}`

  return (
    <Accordion type="single" collapsible defaultValue={defaultOpen ? value : undefined}>
      <AccordionItem
        value={value}
        className="rounded-md bg-muted px-[18px] py-3 data-[state=open]:bg-border"
      >
        <AccordionTrigger className="gap-2.5 py-0 text-sm font-bold text-foreground [&>svg]:order-first">
          <span>{`Week ${week.weekNumber}`}</span>
          <span className="ml-auto flex shrink-0 items-center gap-3.5">
            <span className="text-[13px] font-bold text-foreground">
              {week.percent === null ? EM_DASH : `${Math.round(week.percent)}%`}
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
                      {column}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {week.items.map((item) => (
                  <GradeItemRow key={item.id} item={item} />
                ))}
              </TableBody>
            </Table>
          </AccordionContent>
        )}
      </AccordionItem>
    </Accordion>
  )
}
