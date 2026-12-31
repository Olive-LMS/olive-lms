import type { JSONContent } from '@tiptap/core'
import type { Role } from '@/lib/roles'

export type User = {
  id: string
  name: string
  /** Stored display preference, not derived from name. Derivation breaks on mononyms, non-Latin scripts, and people who prefer a custom value. */
  initials: string
  email: string
  program: string
  role: Role
}

export type Term = { id: string; name: string; startsOn: string; endsOn: string }

export type Course = {
  id: string
  orgId: string
  termId: string
  code: string
  name: string
  tagline: string
}

export type EnrollmentRole = 'student' | 'ta' | 'instructor'
export type Enrollment = {
  id: string
  userId: string
  courseId: string
  role: EnrollmentRole
  enrolledAt: string
}

/**
 * When a unit becomes reachable. Held as a fact so unit state can be computed
 * rather than stored — the design shows one unit available and the next locked,
 * and this is the only thing that explains the difference.
 */
export type ReleaseRule =
  { kind: 'immediate' } | { kind: 'afterUnit'; unitId: string } | { kind: 'onDate'; at: string }

export type Unit = {
  id: string
  courseId: string
  ordinal: number
  title: string
  release: ReleaseRule
}

/** Drives the stepper icon on the lesson screen. */
export type LessonKind = 'video' | 'reading' | 'practice' | 'quiz'

export type Lesson = {
  id: string
  unitId: string
  ordinal: number
  title: string
  subtitle: string
  kind: LessonKind
  durationSeconds: number
  /** Optional material does not count toward course progress. */
  required: boolean
}

/** Formatted text, as the editor's own document tree. Never HTML. */
export type RichText = JSONContent

/** One piece of a lesson, by kind. */
export type LessonBlockContent =
  | { kind: 'text'; data: { doc: RichText } }
  | { kind: 'video'; data: { url: string } }
  | { kind: 'embed'; data: { url: string; title: string } }
  | { kind: 'image'; fileId: string; data: { alt: string } }
  | { kind: 'file'; fileId: string; data: { title: string } }

export type LessonBlock = { id: string; lessonId: string; ordinal: number } & LessonBlockContent

export type TranscriptCue = { id: string; lessonId: string; atSeconds: number; text: string }

export type LessonProgress = {
  id: string
  userId: string
  lessonId: string
  positionSeconds: number
  completedAt: string | null
}

export type Note = {
  id: string
  userId: string
  lessonId: string
  /** Null on a note about the lesson as a whole. */
  atSeconds: number | null
  body: string
  createdAt: string
}

export type GradeCategory = { id: string; courseId: string; name: string; weight: number }

export type GradeItem = {
  id: string
  courseId: string
  categoryId: string
  name: string
  pointsPossible: number
  dueAt: string
}

export type Grade = {
  id: string
  userId: string
  gradeItemId: string
  points: number
  feedback: string
  gradedAt: string
}

/** When work is taken after an item's due date. */
export type LatePolicy = 'refuse' | 'until' | 'accept'

export type Assignment = {
  gradeItemId: string
  instructions: RichText | null
  acceptsText: boolean
  acceptsLink: boolean
  acceptsFiles: boolean
  latePolicy: LatePolicy
  /** Set when `latePolicy` is `until`, and only then. */
  lateUntil: string | null
  /** Null when there is no limit. */
  maxAttempts: number | null
}

export type Submission = {
  id: string
  gradeItemId: string
  userId: string
  attempt: number
  body: RichText | null
  link: string | null
  submittedAt: string
}

/**
 * Bands are ordered high to low; the first whose `min` is met wins.
 *
 * `isPassing` is a fact the scheme owns, not a derivation. Inferring it from
 * band ordering — "everything above the last band passes" — is a guess: a
 * scheme with separate F and F+ bands, or one whose lowest band is a D, would
 * both be read wrongly, and neither is unusual.
 */
export type GradingScheme = {
  id: string
  orgId: string
  name: string
  bands: readonly { letter: string; min: number; isPassing: boolean }[]
}

export type CalendarEventKind = 'lecture' | 'lab' | 'exam' | 'assignment-due'
export type CalendarEvent = {
  id: string
  courseId: string
  unitId: string | null
  lessonId: string | null
  kind: CalendarEventKind
  title: string
  startsAt: string
  endsAt: string
}

export type ActivityKind = 'cohort' | 'feedback' | 'overdue' | 'teamwork'
export type ActivityEvent = {
  id: string
  userId: string
  courseId: string | null
  actorId: string | null
  kind: ActivityKind
  body: string
  occurredAt: string
}

/**
 * What a notification is about. Drives the icon and the circle colour in the
 * row component; neither is stored here. The source design carries a `color`
 * field per row, which is a styling decision written into the data — two rows
 * of the same kind could disagree about their own colour.
 */
export type NotificationKind = 'due' | 'lesson' | 'grade' | 'message'

export type Notification = {
  id: string
  userId: string
  kind: NotificationKind
  body: string
  /** Where the row navigates. Stored, because only the author knows what it is about. */
  href: string
  occurredAt: string
  /** Null until read. "Unread" is derived from this, never stored alongside it. */
  readAt: string | null
}
