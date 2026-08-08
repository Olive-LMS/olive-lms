import type { Lesson, LessonProgress } from '@/fixtures/types'

/**
 * Completed required lessons as a percentage of required lessons.
 *
 * Multiplying before dividing is not a style choice. `7 / 25 * 100` evaluates
 * to 28.000000000000004 because 0.28 has no exact binary representation, and
 * exactly one of the six seeded courses divides that way — so the defect would
 * reach one screen out of six and read as a typo.
 */
export function deriveCourseProgress(
  lessons: readonly Lesson[],
  progress: readonly LessonProgress[],
): number {
  const required = lessons.filter((l) => l.required)
  if (required.length === 0) return 0
  const byLesson = new Map(progress.map((p) => [p.lessonId, p]))
  const complete = required.filter((l) => byLesson.get(l.id)?.completedAt != null).length
  return Math.round((complete * 100) / required.length)
}
