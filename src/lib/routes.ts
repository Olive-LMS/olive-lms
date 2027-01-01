/**
 * Every course and lesson link a screen can render, built in one place so the
 * dashboard and course-list queries cannot drift into two different shapes
 * for the same URL.
 */
export const courseHref = (courseId: string): string => `/courses/${courseId}`

export const lessonHref = (courseId: string, unitId: string, lessonId: string): string =>
  `/courses/${courseId}/units/${unitId}/lessons/${lessonId}`

/**
 * One course's gradebook. The screen opens on a default course when the
 * query string names none, so `/grades` on its own is a legal URL and the
 * navigation entry uses it directly; this builds the form that names a
 * course, which is the only form with a shape to get wrong.
 */
export const gradesHref = (courseId: string): string => `/grades?course=${courseId}`

/**
 * The planner's own URL, `view`/`date`/`kind` always all three present.
 * Every link that can send a reader back into the planner — the Day/Week
 * toggle, each filter chip — goes through this, carrying whichever of the
 * three it is not itself changing forward unchanged: a chip that dropped
 * `date` from its own href would silently move the reader back to today
 * the moment they touched a filter, and a toggle that dropped `kind` would
 * silently clear whatever filter was active. Building the query string in
 * one place is what keeps every caller in this file's own agreement rather
 * than each reconstructing the same three-parameter shape by hand.
 */
export const plannerHref = (params: { view: 'day' | 'week'; date: string; kind: string }): string =>
  `/planner?view=${params.view}&date=${params.date}&kind=${params.kind}`

/** Where one lesson's material is written. */
export const materialHref = (courseId: string, lessonId: string): string =>
  `/teaching/content/${lessonId}?course=${courseId}`

/** One course on one of the teaching screens, which all name it the same way. */
export const teachingHref = (
  screen: 'content' | 'grading' | 'roster',
  courseId: string,
  itemId?: string,
): string => `/teaching/${screen}?course=${courseId}${itemId ? `&item=${itemId}` : ''}`

/** Where a student hands in one assignment. */
export const assignmentHref = (courseId: string, itemId: string): string =>
  `/courses/${courseId}/assignments/${itemId}`

/** One student's work for one assignment, as whoever marks it reads it. */
export const studentWorkHref = (courseId: string, itemId: string, userId: string): string =>
  `/teaching/grading/${itemId}/${userId}?course=${courseId}`

// The two addresses that answer anyone, for whatever watches the server. The
// request log loads this file as it stands, so it keeps to syntax that
// disappears with its types and imports nothing.

/** Answers whenever the process can answer. */
export const LIVENESS_PATH = '/api/health/live'

/** Answers 200 only when the database, file storage and migrations are all in order. */
export const READINESS_PATH = '/api/health/ready'
