import type { Lesson, LessonProgress } from '@/fixtures/types'

/** How far through a lesson the learner is, 0–100. */
export function deriveLessonProgress(lesson: Lesson, progress: LessonProgress | undefined): number {
  if (progress?.completedAt != null) return 100
  if (!progress || lesson.durationSeconds <= 0) return 0
  const percent = (progress.positionSeconds * 100) / lesson.durationSeconds
  return Math.max(0, Math.min(100, Math.round(percent)))
}

/** Seconds of unwatched material left across a set of lessons. */
export function remainingSeconds(
  lessons: readonly Lesson[],
  progress: readonly LessonProgress[],
): number {
  const byLesson = new Map(progress.map((p) => [p.lessonId, p]))
  return lessons.reduce((total, lesson) => {
    const p = byLesson.get(lesson.id)
    if (p?.completedAt != null) return total
    return total + Math.max(0, lesson.durationSeconds - (p?.positionSeconds ?? 0))
  }, 0)
}
