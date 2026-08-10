import type { Grade, GradeCategory, GradeItem, GradingScheme } from '@/fixtures/types'

/**
 * The percentage at which a result starts passing under this scheme.
 *
 * A scheme where no band passes has a floor of Infinity, so a caller
 * comparing `percent >= passingFloor(scheme)` credits nothing rather than
 * everything. That falls out of `Math.min()` itself, which answers Infinity
 * for an empty list — the identity that makes each further argument only
 * able to lower the result. No separate empty-list branch: one would restate
 * the value the language already gives, while reading as though it changed
 * the answer.
 */
export function passingFloor(scheme: GradingScheme): number {
  return Math.min(...scheme.bands.filter((b) => b.isPassing).map((b) => b.min))
}

const DAY_MS = 86_400_000

export type GradeItemView = {
  id: string
  name: string
  categoryName: string
  pointsPossible: number
  /** Null until the item is graded. */
  points: number | null
  rangeLabel: string
  /** Unrounded. Callers round for display. Null while ungraded. */
  percent: number | null
  weightLabel: string
  isPassing: boolean | null
  feedback: string | null
}

export type GradeWeekView = {
  weekNumber: number
  items: GradeItemView[]
  percent: number | null
  isPassing: boolean | null
}

/**
 * Which week of the term a date falls in, counting from 1. Weeks run
 * Monday-to-Sunday from the term's start date. `termStartsOn` is a bare date,
 * so it is parsed as UTC midnight rather than local midnight, and both sides
 * are reduced to UTC day numbers before subtracting — reading either through
 * local time can shift which calendar day it lands on, and a shift of one day
 * at a week boundary moves an item into the wrong week.
 */
function weekNumberOf(iso: string, termStartsOn: string): number {
  const start = new Date(`${termStartsOn}T00:00:00.000Z`)
  const at = new Date(iso)
  const startDay = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())
  const atDay = Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate())
  return Math.floor((atDay - startDay) / DAY_MS / 7) + 1
}

/**
 * A course's grade items grouped into the term weeks their due dates fall in.
 *
 * Only weeks that hold items appear. A week is a grouping of items, so a week
 * with none is not an empty week — it is not a week. The source design shows
 * two of them carrying a stored percentage above an empty table.
 *
 * An ungraded item stays pending rather than scoring zero, and a week of only
 * ungraded items has no percentage at all. This is the same reasoning
 * `computeCourseGrade` applies to categories: an unsat final exam counted as
 * zero turns a B+ into a D− and makes the gradebook actively misleading for
 * most of a term.
 *
 * The week percentage is points-based — earned over possible across that
 * week's graded items — not a weighted rollup. Category weights answer "what
 * is this course worth", which is `computeCourseGrade`'s question; a week
 * spans categories and its own number is a straight ratio.
 */
export function groupItemsIntoWeeks(
  items: readonly GradeItem[],
  categories: readonly GradeCategory[],
  grades: readonly Grade[],
  scheme: GradingScheme,
  termStartsOn: string,
): GradeWeekView[] {
  const floor = passingFloor(scheme)
  const categoryById = new Map(categories.map((c) => [c.id, c]))
  const gradeByItem = new Map(grades.map((g) => [g.gradeItemId, g]))

  const byWeek = new Map<number, GradeItemView[]>()

  for (const item of items) {
    const category = categoryById.get(item.categoryId)
    if (!category) continue
    const grade = gradeByItem.get(item.id)
    const percent =
      grade && item.pointsPossible > 0 ? (grade.points * 100) / item.pointsPossible : null

    const view: GradeItemView = {
      id: item.id,
      name: item.name,
      categoryName: category.name,
      pointsPossible: item.pointsPossible,
      points: grade ? grade.points : null,
      rangeLabel: `0 - ${item.pointsPossible}`,
      percent,
      weightLabel: `${category.weight}%`,
      isPassing: percent === null ? null : percent >= floor,
      feedback: grade ? grade.feedback : null,
    }

    const week = weekNumberOf(item.dueAt, termStartsOn)
    const list = byWeek.get(week)
    if (list) list.push(view)
    else byWeek.set(week, [view])
  }

  return [...byWeek.entries()]
    .sort(([a], [b]) => a - b)
    .map(([weekNumber, weekItems]) => {
      const graded = weekItems.filter((i) => i.points !== null)
      const possible = graded.reduce((sum, i) => sum + i.pointsPossible, 0)
      const earned = graded.reduce((sum, i) => sum + i.points!, 0)
      const percent = graded.length === 0 || possible === 0 ? null : (earned * 100) / possible
      return {
        weekNumber,
        items: weekItems,
        percent,
        isPassing: percent === null ? null : percent >= floor,
      }
    })
}
