import { and, asc, count, desc, eq } from 'drizzle-orm'
import { getDb } from '@/db/client'
import {
  assignments,
  courses,
  enrollments,
  files,
  gradeItems,
  grades,
  submissionFiles,
  submissions,
} from '@/db/schema'
import type { GradeItem, RichText } from '@/fixtures/types'
import type { FileView } from '@/lib/files'
import { formatDeadline } from '@/lib/format'
import { assignmentHref, courseHref } from '@/lib/routes'
import {
  closesAt,
  handInStatus,
  handInWindow,
  isLate,
  type HandInStatus,
  type HandInWindow,
} from '@/server/derive/hand-in'
import type { CurrentUser } from '@/server/auth/current-user'
import { isEnrolled } from './enrollment'

export type AssignmentRow = {
  itemId: string
  name: string
  href: string
  dueLabel: string
  status: HandInStatus
}

/** Everything one student can hand in for a course. The caller has checked they are in it. */
export async function getAssignments(
  userId: string,
  courseId: string,
  now: string,
): Promise<AssignmentRow[]> {
  const db = getDb()
  const mine = db
    .select({ gradeItemId: submissions.gradeItemId, n: count().as('n') })
    .from(submissions)
    .where(eq(submissions.userId, userId))
    .groupBy(submissions.gradeItemId)
    .as('mine')
  const rows = await db
    .select({ item: gradeItems, attemptsMade: mine.n, gradeId: grades.id })
    .from(assignments)
    .innerJoin(gradeItems, eq(gradeItems.id, assignments.gradeItemId))
    .leftJoin(mine, eq(mine.gradeItemId, assignments.gradeItemId))
    .leftJoin(grades, and(eq(grades.gradeItemId, gradeItems.id), eq(grades.userId, userId)))
    .where(eq(gradeItems.courseId, courseId))
    .orderBy(asc(gradeItems.dueAt), asc(gradeItems.id))
  return rows.map(({ item, attemptsMade, gradeId }) => ({
    itemId: item.id,
    name: item.name,
    href: assignmentHref(courseId, item.id),
    dueLabel: formatDeadline(item.dueAt),
    status: handInStatus(
      { isMarked: gradeId !== null, attemptsMade: attemptsMade ?? 0, dueAt: item.dueAt },
      now,
    ),
  }))
}

export type AttemptView = {
  /** Doubles as the receipt number. */
  id: string
  attempt: number
  whenLabel: string
  isLate: boolean
  body: RichText | null
  link: string | null
  files: FileView[]
}

/** One student's hand-ins for one item, the latest first. Not gated: the caller has checked. */
export async function getAttempts(
  item: Pick<GradeItem, 'id' | 'dueAt'>,
  userId: string,
): Promise<AttemptView[]> {
  const db = getDb()
  const mine = and(eq(submissions.gradeItemId, item.id), eq(submissions.userId, userId))
  const [rows, fileRows] = await Promise.all([
    db.select().from(submissions).where(mine).orderBy(desc(submissions.attempt)),
    db
      .select({
        submissionId: submissionFiles.submissionId,
        file: { id: files.id, name: files.name, size: files.size },
      })
      .from(submissionFiles)
      .innerJoin(files, eq(files.id, submissionFiles.fileId))
      .innerJoin(submissions, eq(submissions.id, submissionFiles.submissionId))
      .where(mine)
      .orderBy(asc(files.createdAt), asc(files.id)),
  ])
  return rows.map(({ id, attempt, submittedAt, body, link }) => ({
    id,
    attempt,
    whenLabel: formatDeadline(submittedAt),
    isLate: isLate(submittedAt, item.dueAt),
    body,
    link,
    files: fileRows.filter((f) => f.submissionId === id).map((f) => f.file),
  }))
}

export type AssignmentView = {
  itemId: string
  courseId: string
  courseName: string
  courseHref: string
  name: string
  pointsPossible: number
  dueLabel: string
  /** What happens to late work. `until` is set when it is taken for a while. */
  late: { kind: 'accepted' | 'refused' } | { kind: 'until'; until: string }
  instructions: RichText | null
  accepts: { text: boolean; link: boolean; files: boolean }
  status: HandInStatus
  window: HandInWindow
  /** Handing in now would count as late. */
  wouldBeLate: boolean
  /** False for someone teaching the course, who sees this as a student would. */
  isStudent: boolean
  attempts: AttemptView[]
  mark: { points: number; feedback: string } | null
}

export type OpenAssignment = typeof assignments.$inferSelect & { item: GradeItem }

/** The assignment, if it is in a course this person can open. */
export async function openAssignment(
  user: Pick<CurrentUser, 'id' | 'orgId'>,
  itemId: string,
): Promise<OpenAssignment | null> {
  const [found] = await getDb()
    .select({ assignment: assignments, item: gradeItems })
    .from(assignments)
    .innerJoin(gradeItems, eq(gradeItems.id, assignments.gradeItemId))
    .where(and(eq(assignments.gradeItemId, itemId), eq(assignments.orgId, user.orgId)))
  if (!found || !(await isEnrolled(user.id, found.item.courseId))) return null
  return { ...found.assignment, item: found.item }
}

/** One assignment as a student sees it, or null when it is not in a course they can open. */
export async function getAssignment(
  userId: string,
  courseId: string,
  itemId: string,
  now: string,
): Promise<AssignmentView | null> {
  if (!(await isEnrolled(userId, courseId))) return null
  const db = getDb()
  const [found] = await db
    .select({ assignment: assignments, item: gradeItems, course: courses, role: enrollments.role })
    .from(assignments)
    .innerJoin(gradeItems, eq(gradeItems.id, assignments.gradeItemId))
    .innerJoin(courses, eq(courses.id, gradeItems.courseId))
    .innerJoin(
      enrollments,
      and(eq(enrollments.courseId, courses.id), eq(enrollments.userId, userId)),
    )
    .where(and(eq(gradeItems.id, itemId), eq(courses.id, courseId)))
  if (!found) return null
  const { assignment, item, course, role } = found
  const [attempts, [grade]] = await Promise.all([
    getAttempts(item, userId),
    db
      .select()
      .from(grades)
      .where(and(eq(grades.gradeItemId, itemId), eq(grades.userId, userId))),
  ])

  const rules = { ...assignment, dueAt: item.dueAt }
  const closes = closesAt(rules)
  return {
    itemId,
    courseId,
    courseName: course.name,
    courseHref: courseHref(courseId),
    name: item.name,
    pointsPossible: item.pointsPossible,
    dueLabel: formatDeadline(item.dueAt),
    late:
      closes === null
        ? { kind: 'accepted' }
        : closes === item.dueAt
          ? { kind: 'refused' }
          : { kind: 'until', until: formatDeadline(closes) },
    instructions: assignment.instructions,
    accepts: {
      text: assignment.acceptsText,
      link: assignment.acceptsLink,
      files: assignment.acceptsFiles,
    },
    status: handInStatus(
      { isMarked: grade !== undefined, attemptsMade: attempts.length, dueAt: item.dueAt },
      now,
    ),
    window: handInWindow(rules, attempts.length, now),
    wouldBeLate: isLate(now, item.dueAt),
    isStudent: role === 'student',
    attempts,
    mark: grade ? { points: grade.points, feedback: grade.feedback } : null,
  }
}
