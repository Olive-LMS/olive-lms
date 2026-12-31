import { and, asc, eq, inArray, type SQL } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { gradeCategories, gradeItems, grades, gradingSchemes } from '@/db/schema'
import type { Course, Grade, GradeCategory, GradeItem, GradingScheme } from '@/fixtures/types'

export type CourseAssessment = {
  categories: GradeCategory[]
  items: GradeItem[]
  grades: Grade[]
  scheme: GradingScheme
}

/**
 * Everything one learner's grade in one course is computed from: the course's
 * categories and items, that learner's own marks, and the letter scale.
 */
export function assessmentFor(
  course: Pick<Course, 'id' | 'orgId'>,
  userId: string,
): Promise<CourseAssessment> {
  return load(course, eq(grades.userId, userId))
}

/**
 * The same for everyone in the course, so `grades` mixes learners. Only for
 * the people teaching it.
 */
export function classAssessment(course: Pick<Course, 'id' | 'orgId'>): Promise<CourseAssessment> {
  return load(course)
}

async function load(course: Pick<Course, 'id' | 'orgId'>, whose?: SQL): Promise<CourseAssessment> {
  const db = getDb()
  const courseItemIds = db
    .select({ id: gradeItems.id })
    .from(gradeItems)
    .where(eq(gradeItems.courseId, course.id))

  const [categories, items, marks, [scheme]] = await Promise.all([
    db
      .select()
      .from(gradeCategories)
      .where(eq(gradeCategories.courseId, course.id))
      .orderBy(asc(gradeCategories.createdAt), asc(gradeCategories.id)),
    db
      .select()
      .from(gradeItems)
      .where(eq(gradeItems.courseId, course.id))
      .orderBy(asc(gradeItems.dueAt), asc(gradeItems.id)),
    db
      .select()
      .from(grades)
      .where(and(whose, inArray(grades.gradeItemId, courseItemIds))),
    db
      .select()
      .from(gradingSchemes)
      .where(eq(gradingSchemes.orgId, course.orgId))
      .orderBy(asc(gradingSchemes.createdAt), asc(gradingSchemes.id))
      .limit(1),
  ])
  if (!scheme) throw new Error(`Organization ${course.orgId} has no grading scheme`)

  return { categories, items, grades: marks, scheme }
}
