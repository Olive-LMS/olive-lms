import type { Grade, GradeCategory, GradeItem, GradingScheme } from '@/fixtures/types'

export type CourseGrade = { percent: number; letter: string }

/**
 * A course grade from weighted categories.
 *
 * A category with no graded items is excluded and the remaining weights are
 * rescaled, rather than the category counting as a zero. An unsat final exam
 * is worth 30% of a course; counting it as zero turns a B+ into a D− and makes
 * the gradebook actively misleading for most of a term.
 *
 * Returns null when nothing at all is graded — the design renders that as an
 * em-dash, not as 0%.
 *
 * `percent` is unrounded. Callers round for display; the letter comes from the
 * unrounded value so a 89.6 does not round into a band it did not earn.
 */
export function computeCourseGrade(
  categories: readonly GradeCategory[],
  items: readonly GradeItem[],
  grades: readonly Grade[],
  scheme: GradingScheme,
): CourseGrade | null {
  const gradeByItem = new Map(grades.map((g) => [g.gradeItemId, g]))

  const scored: { weight: number; percent: number }[] = []
  for (const category of categories) {
    const graded = items.filter((i) => i.categoryId === category.id && gradeByItem.has(i.id))
    // No separate empty-list check: summing no points gives 0, which this
    // guard already excludes. A category with nothing graded and a category
    // whose graded items are all worth zero points are the same case here —
    // there is no ratio to compute either way.
    const possible = graded.reduce((sum, i) => sum + i.pointsPossible, 0)
    if (possible === 0) continue
    const earned = graded.reduce((sum, i) => sum + gradeByItem.get(i.id)!.points, 0)
    scored.push({ weight: category.weight, percent: (earned * 100) / possible })
  }

  const totalWeight = scored.reduce((sum, c) => sum + c.weight, 0)
  if (totalWeight === 0) return null

  const percent = scored.reduce((sum, c) => sum + c.weight * c.percent, 0) / totalWeight
  return { percent, letter: letterFor(percent, scheme) }
}

/**
 * The first band whose floor the percentage reaches. Bands run high to low.
 *
 * A scheme with no band this percentage reaches is malformed — every usable
 * scheme has a lowest band with a floor of zero, which any non-negative
 * percentage clears, and `fixtures.test.ts` holds the shipped one to that.
 * Falling back to the lowest band instead of saying so would answer a
 * scheme that cannot grade the result with a letter it did not define, which
 * reads as a grade rather than as the data defect it is.
 */
export function letterFor(percent: number, scheme: GradingScheme): string {
  const band = scheme.bands.find((b) => percent >= b.min)
  if (!band) {
    throw new Error(`no band in grading scheme ${scheme.id} covers ${percent}%`)
  }
  return band.letter
}
