import Link from 'next/link'
import { Icon } from '@/components/olive/icon'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { CourseListCourse, CourseListUnit } from '@/server/queries/course-list'

const UNIT_STATE_LABEL: Record<CourseListUnit['state'], string> = {
  done: 'Complete',
  current: 'In progress',
  available: 'Available',
  locked: 'Locked',
}

/**
 * A unit's state, all four treatments AA. `done` and `available` share the
 * same grey pill and differ only by label — neither is the state a learner
 * needs drawn to, so there is no reason to tell them apart visually. `locked`
 * carries no pill at all: a lock icon plus muted text reads as "not a status
 * to act on" rather than as a fourth colour competing with the other three.
 *
 * `current` is the one deviation from the source design, which renders it as
 * 11px bold text in `--accent-yellow-2` (#F0C419) — 1.66:1 against white,
 * nowhere near WCAG AA's 4.5:1 floor for text. It becomes the design's own
 * yellow pill instead: `--pill-yellow-foreground` on `--pill-yellow`,
 * already contrast-audited in `theme.contrast.test.ts`. The source design
 * itself reaches for that same `pill pill-yellow` treatment for an
 * in-progress unit on its course journey screen, and so does this codebase:
 * `CourseJourney` (`src/components/olive/course/course-journey.tsx`) fills a
 * `current` unit's node from that pair and repeats it on the "In progress"
 * badge beside the unit title. Both screens say the same state the same way
 * rather than each inventing its own.
 */
function UnitState({ state }: { state: CourseListUnit['state'] }) {
  if (state === 'locked') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-muted-foreground-subtle">
        <Icon name="lock" size={12} aria-hidden />
        {UNIT_STATE_LABEL.locked}
      </span>
    )
  }
  return (
    <Badge variant={state === 'current' ? 'yellow' : 'grey'} className="shrink-0">
      {UNIT_STATE_LABEL[state]}
    </Badge>
  )
}

/**
 * One row of the enrolled-course list: a collapsed summary that expands to
 * the course's units and their derived state.
 *
 * Wraps its own `Accordion` rather than taking an item id from a caller,
 * because the design's own prototype makes only one course expandable at a
 * time across the whole list (a single shared `open` id), while this
 * component's contract — one course in, nothing about its neighbours — has
 * no way to coordinate that across rows. Each row keeps its own disclosure
 * state instead, so more than one course can be open at once; a page that
 * later wants the prototype's mutual exclusivity would have to hoist that
 * state above this component, not add it here.
 *
 * The "Go to course" link sits beside `AccordionTrigger`, not inside it: a
 * link nested inside a button is invalid HTML and axe's `nested-interactive`
 * rule flags it, so the trigger only ever toggles the disclosure and the
 * link only ever navigates.
 *
 * `AccordionContent` renders with no `forceMount`: Radix unmounts it from the
 * DOM entirely while collapsed, the same as every other `Accordion` usage in
 * this codebase, so a query has to open the row before it can see a unit's
 * state — `course-list-row.test.tsx` does this everywhere it checks unit
 * content, the same way `accordion.test.tsx` already does for its own
 * disclosure. `forceMount` looks like the fix for a test that would
 * otherwise pass without ever seeing real markup, but it is not a safe one
 * here: Radix's own `CollapsibleContentImpl` computes the visibility it
 * paints — `isOpen`, and the `hidden` attribute it derives from `isOpen` —
 * from `context.open || isPresent`, where `isPresent` mirrors the `present`
 * value `forceMount` hard-codes to `true`. That makes `isOpen` true
 * unconditionally, so content mounted with `forceMount` never receives the
 * `hidden` attribute regardless of whether the accordion is actually open —
 * confirmed by rendering this page and inspecting the DOM directly, not
 * assumed from reading the source: every course rendered its full unit list
 * on first paint, with every row already open. The closing keyframe
 * (`accordion-up`, `src/app/globals.css`) does not cover this either — it
 * has no `animation-fill-mode: forwards`, so the height it animates to
 * reverts once the animation ends, which is invisible only because the
 * non-`forceMount` path unmounts the node before that would ever show.
 *
 * The row's radius is the design's literal 14px — `.course-list-row`, and the
 * matching `0 0 14px 14px` on the unit list that opens beneath it, which one
 * radius on this shared wrapper covers for both. 14px has no step on this
 * app's radius ladder (8, 12, 16, 20, 24, 28, 32), so it is written as an
 * arbitrary value rather than rounded to whichever step sits nearest.
 */
export function CourseListRow({ course }: { course: CourseListCourse }) {
  return (
    <Accordion type="single" collapsible className="rounded-[14px] bg-card shadow-card">
      <AccordionItem value={course.id} className="group px-4 sm:px-5">
        <div className="flex items-center gap-3 py-1">
          {/* `[&>svg]:order-first` puts the disclosure caret at the row's
              leading edge, where the design's own `.course-list-row .caret`
              sits — before the course code, not after the tagline. The
              chevron itself comes from `AccordionTrigger`, which appends it
              after whatever children it is given; reordering it in flex is
              what keeps the position right without this row rebuilding a
              disclosure the shared primitive already owns. */}
          <AccordionTrigger className="min-w-0 flex-1 gap-3 py-3 [&>svg]:order-first">
            <Badge variant="grey" className="shrink-0">
              {course.code}
            </Badge>
            <span className="min-w-0 flex-1 truncate text-sm font-bold text-foreground">
              {course.name}
            </span>
            {/* Hidden once the row is open: the expanded unit list already
                says more about the course than this caption did. */}
            <span className="hidden max-w-[35%] truncate text-xs italic text-muted-foreground group-data-[state=open]:hidden sm:block">
              {course.tagline}
            </span>
          </AccordionTrigger>
          {/* `ml-auto` is load-bearing, not cosmetic. `AccordionHeader` — the
              `<h3>` the shared `AccordionTrigger` wraps every trigger in — is
              a flex item with no grow of its own, so it sizes to its content
              no matter what `flex-1` the trigger inside it carries. Without
              this, the progress figure and the link land wherever the course
              name happens to end rather than at the row's right edge, which
              is where the design puts them (`margin-left: auto`). */}
          <span className="ml-auto shrink-0 text-xs font-semibold text-muted-foreground-subtle">
            {course.progress}%
          </span>
          <Button asChild variant="olive" size="sm" className="shrink-0">
            <Link href={course.href} aria-label={`Open ${course.name}`}>
              Go to course
            </Link>
          </Button>
        </div>
        <AccordionContent className="pb-4">
          <ul role="list" className="flex flex-col gap-1.5">
            {course.units.map((unit) => (
              <li key={unit.id} className="flex items-center gap-3 text-sm text-foreground">
                <Badge variant="grey" className="min-w-[52px] shrink-0 justify-center">
                  Unit {unit.ordinal}
                </Badge>
                <span className="min-w-0 flex-1 truncate">{unit.title}</span>
                <UnitState state={unit.state} />
              </li>
            ))}
          </ul>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}
