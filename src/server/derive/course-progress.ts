import type { Lesson, LessonProgress } from '@/fixtures/types'

/**
 * Completed required lessons as a percentage of required lessons.
 *
 * Multiplying before dividing is not a style choice. Dividing first loses a
 * bit to binary representation, and rounding does not always absorb it: 23 of
 * 40 comes out as 57.49999999999999 and rounds down to 57, where multiplying
 * first gives exactly 57.5 and rounds up to 58.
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
