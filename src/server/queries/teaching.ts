import { and, asc, count, desc, eq, inArray } from 'drizzle-orm'
import { getDb } from '@/db/client'
import {
  assignments,
  enrollments,
  grades,
  lessons,
  submissions,
  terms,
  transcriptCues,
  units,
  users,
} from '@/db/schema'
import type { Assignment, GradeCategory, GradeItem, LessonKind, Term } from '@/fixtures/types'
import { formatClock } from '@/lib/format'
import { formatTranscript } from '@/lib/transcript'
import { dayOf } from '@/lib/zoned-time'
import { isLate } from '@/server/derive/hand-in'
import { computeCourseGrade } from '@/server/grading/compute'
import { classAssessment } from './assessment'
import { getBlocks, type BlockView } from './lesson'
import type { TaughtCourse } from './taught-courses'

export type TeachingCourse = {
  id: string
  code: string
  name: string
  termName: string
  isPublished: boolean
  students: number
  units: number
}

/** The courses someone runs, with enough about each to tell which needs work. */
export async function getTeachingOverview(
  taught: readonly TaughtCourse[],
): Promise<TeachingCourse[]> {
  if (taught.length === 0) return []
  const db = getDb()
  const ids = taught.map((c) => c.id)
  const [termRows, studentRows, unitRows] = await Promise.all([
    db
      .select()
      .from(terms)
      .where(inArray(terms.id, [...new Set(taught.map((c) => c.termId))])),
    db
      .select({ id: enrollments.courseId, n: count() })
      .from(enrollments)
      .where(and(inArray(enrollments.courseId, ids), eq(enrollments.role, 'student')))
      .groupBy(enrollments.courseId),
    db
      .select({ id: units.courseId, n: count() })
      .from(units)
      .where(inArray(units.courseId, ids))
      .groupBy(units.courseId),
  ])
  const counted = (rows: { id: string; n: number }[], id: string) =>
    rows.find((r) => r.id === id)?.n ?? 0
  return taught.map((course) => ({
    id: course.id,
    code: course.code,
    name: course.name,
    termName: termRows.find((t) => t.id === course.termId)!.name,
    isPublished: course.publishedAt !== null,
    students: counted(studentRows, course.id),
    units: counted(unitRows, course.id),
  }))
}

/** An institution's terms, the latest first. */
export function getTerms(orgId: string): Promise<Term[]> {
  return getDb()
    .select()
    .from(terms)
    .where(eq(terms.orgId, orgId))
    .orderBy(desc(terms.startsOn), asc(terms.id))
}

export type OutlineLesson = {
  id: string
  ordinal: number
  title: string
  subtitle: string
  kind: LessonKind
  /** As `parseLength` reads it back. */
  length: string
  required: boolean
}

export type OutlineUnit = {
  id: string
  ordinal: number
  title: string
  /** The value of the form's release choice. */
  release: string
  releaseOn: string
  releaseLabel: string
  lessons: OutlineLesson[]
}

/** A course's units and lessons as they are edited: rules and facts, and nobody's progress. */
export async function getOutline(courseId: string, timeZone: string): Promise<OutlineUnit[]> {
  const db = getDb()
  const [unitRows, lessonRows] = await Promise.all([
    db
      .select()
      .from(units)
      .where(eq(units.courseId, courseId))
      .orderBy(asc(units.ordinal), asc(units.id)),
    db
      .select({ lesson: lessons })
      .from(lessons)
      .innerJoin(units, eq(units.id, lessons.unitId))
      .where(eq(units.courseId, courseId))
      .orderBy(asc(lessons.ordinal), asc(lessons.id)),
  ])

  return unitRows.map((unit) => {
    const after = unitRows.find((u) => u.id === unit.releaseAfterUnitId)
    const releaseOn = unit.releaseAt ? dayOf(unit.releaseAt, timeZone) : ''
    return {
      id: unit.id,
      ordinal: unit.ordinal,
      title: unit.title,
      release: after ? `after:${after.id}` : unit.releaseKind,
      releaseOn,
      releaseLabel: after
        ? `Opens after unit ${after.ordinal}`
        : releaseOn
          ? `Opens ${releaseOn}`
          : 'Open from the start',
      lessons: lessonRows
        .filter(({ lesson }) => lesson.unitId === unit.id)
        .map(({ lesson }) => ({
          id: lesson.id,
          ordinal: lesson.ordinal,
          title: lesson.title,
          subtitle: lesson.subtitle,
          kind: lesson.kind,
          length: formatClock(lesson.durationSeconds),
          required: lesson.required,
        })),
    }
  })
}

export type Material = {
  lessonId: string
  title: string
  unitTitle: string
  durationSeconds: number
  blocks: (BlockView & { version: number })[]
  /** As `parseTranscript` reads it back. */
  transcript: string
}

/** One lesson's material as it is edited, or null when the lesson is not in this course. */
export async function getMaterial(courseId: string, lessonId: string): Promise<Material | null> {
  const db = getDb()
  const [found] = await db
    .select({ lesson: lessons, unitTitle: units.title })
    .from(lessons)
    .innerJoin(units, eq(units.id, lessons.unitId))
    .where(and(eq(lessons.id, lessonId), eq(units.courseId, courseId)))
  if (!found) return null
  const [blocks, cues] = await Promise.all([
    getBlocks(lessonId),
    db
      .select()
      .from(transcriptCues)
      .where(eq(transcriptCues.lessonId, lessonId))
      .orderBy(asc(transcriptCues.atSeconds), asc(transcriptCues.id)),
  ])
  return {
    lessonId,
    title: found.lesson.title,
    unitTitle: found.unitTitle,
    durationSeconds: found.lesson.durationSeconds,
    blocks,
    transcript: formatTranscript(cues),
  }
}

export type RosterPerson = {
  userId: string
  name: string
  email: string
  role: 'student' | 'ta' | 'instructor'
}

const ROLE_ORDER = { instructor: 0, ta: 1, student: 2 } as const

/** Everyone in a course, the people teaching it first. */
export async function getRoster(courseId: string): Promise<RosterPerson[]> {
  const rows = await getDb()
    .select({ userId: users.id, name: users.name, email: users.email, role: enrollments.role })
    .from(enrollments)
    .innerJoin(users, eq(users.id, enrollments.userId))
    .where(eq(enrollments.courseId, courseId))
    .orderBy(asc(users.name), asc(users.id))
  return rows.sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role])
}

export type MarkbookStudent = {
  userId: string
  name: string
  /** `B+ · 88%`, or an em dash before anything is marked. */
  grade: string
  /** By item id. Absent where there is no mark. */
  marks: Record<string, { points: number; feedback: string }>
}

export type Markbook = {
  categories: GradeCategory[]
  items: GradeItem[]
  students: MarkbookStudent[]
}

/** Every student's marks in one course, with the course grade each one is shown. */
export async function getMarkbook(course: TaughtCourse): Promise<Markbook> {
  const [{ categories, items, grades, scheme }, people] = await Promise.all([
    classAssessment(course),
    getRoster(course.id),
  ])
  return {
    categories,
    items,
    students: people
      .filter((p) => p.role === 'student')
      .map(({ userId, name }) => {
        const mine = grades.filter((g) => g.userId === userId)
        const grade = computeCourseGrade(categories, items, mine, scheme)
        return {
          userId,
          name,
          grade: grade ? `${grade.letter} · ${Math.round(grade.percent)}%` : '—',
          marks: Object.fromEntries(
            mine.map((g) => [g.gradeItemId, { points: g.points, feedback: g.feedback }]),
          ),
        }
      }),
  }
}

export type HandIn = { attempt: number; submittedAt: string; isLate: boolean; isNew: boolean }

export type Collection = {
  /** Null when this item is only marked. */
  assignment: Assignment | null
  /** Each student's latest hand-in, by user id. */
  latest: Record<string, HandIn>
}

/** What students have handed in for one item, and how they are asked to. */
export async function getCollection(item: GradeItem): Promise<Collection> {
  const db = getDb()
  const [[assignment], rows, marks] = await Promise.all([
    db.select().from(assignments).where(eq(assignments.gradeItemId, item.id)),
    db
      .select()
      .from(submissions)
      .where(eq(submissions.gradeItemId, item.id))
      .orderBy(asc(submissions.attempt)),
    db.select().from(grades).where(eq(grades.gradeItemId, item.id)),
  ])
  const gradedAt = new Map(marks.map((g) => [g.userId, g.gradedAt]))
  return {
    assignment: assignment ?? null,
    // In order of attempt, so a later one takes the place of an earlier.
    latest: Object.fromEntries(
      rows.map((row) => [
        row.userId,
        {
          attempt: row.attempt,
          submittedAt: row.submittedAt,
          isLate: isLate(row.submittedAt, item.dueAt),
          isNew: row.submittedAt > (gradedAt.get(row.userId) ?? ''),
        },
      ]),
    ),
  }
}
