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
    if (graded.length === 0) continue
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

/** The first band whose floor the percentage reaches. Bands run high to low. */
export function letterFor(percent: number, scheme: GradingScheme): string {
  for (const band of scheme.bands) {
    if (percent >= band.min) return band.letter
  }
  return scheme.bands[scheme.bands.length - 1]!.letter
}
