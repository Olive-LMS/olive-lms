/**
 * Every course and lesson link a screen can render, built in one place so the
 * dashboard and course-list queries cannot drift into two different shapes
 * for the same URL.
 */
export const courseHref = (courseId: string): string => `/courses/${courseId}`

export const lessonHref = (courseId: string, unitId: string, lessonId: string): string =>
  `/courses/${courseId}/units/${unitId}/lessons/${lessonId}`
