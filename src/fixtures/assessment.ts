import { ORG_ID } from './catalog'
import { CURRENT_USER_ID } from './users'
import type { Grade, GradeCategory, GradeItem, GradingScheme } from './types'

/**
 * Category weights sum to 100 within each graded course. PHY101, PHI102, and
 * POL101 have no categories at all — nothing has been graded there yet, which
 * is why the design shows an em-dash instead of a letter for those three.
 */
export const gradeCategories: readonly GradeCategory[] = [
  // PSY101 — Assignments 40, Quizzes 20, Participation 10, Final Exam 30
  { id: 'gcat_psy101_assignments', courseId: 'crs_psy101', name: 'Assignments', weight: 40 },
  { id: 'gcat_psy101_quizzes', courseId: 'crs_psy101', name: 'Quizzes', weight: 20 },
  { id: 'gcat_psy101_participation', courseId: 'crs_psy101', name: 'Participation', weight: 10 },
  { id: 'gcat_psy101_final', courseId: 'crs_psy101', name: 'Final Exam', weight: 30 },

  // SOC101 — Assignments 60, Quizzes 40
  { id: 'gcat_soc101_assignments', courseId: 'crs_soc101', name: 'Assignments', weight: 60 },
  { id: 'gcat_soc101_quizzes', courseId: 'crs_soc101', name: 'Quizzes', weight: 40 },

  // MAT201 — Homework 50, Midterm 50
  { id: 'gcat_mat201_homework', courseId: 'crs_mat201', name: 'Homework', weight: 50 },
  { id: 'gcat_mat201_midterm', courseId: 'crs_mat201', name: 'Midterm', weight: 50 },
]

export const gradeItems: readonly GradeItem[] = [
  // PSY101 — Assignments: 38/40 and 50/60 → 88/100 = 88%
  {
    id: 'gitm_psy101_assignment_1',
    courseId: 'crs_psy101',
    categoryId: 'gcat_psy101_assignments',
    name: 'Assignment 1: Case Study Analysis',
    pointsPossible: 40,
    dueAt: '2026-04-20T23:59:00.000Z',
  },
  {
    id: 'gitm_psy101_assignment_2',
    courseId: 'crs_psy101',
    categoryId: 'gcat_psy101_assignments',
    name: 'Peer-Graded Assignment: Research Proposal',
    pointsPossible: 60,
    dueAt: '2026-05-04T23:59:00.000Z',
  },
  // PSY101 — Quizzes: 18/20 = 90%
  {
    id: 'gitm_psy101_quiz_1',
    courseId: 'crs_psy101',
    categoryId: 'gcat_psy101_quizzes',
    name: 'Unit 3 Quiz: Research Methods',
    pointsPossible: 20,
    dueAt: '2026-04-27T23:59:00.000Z',
  },
  // PSY101 — Participation: 87/100 = 87%
  {
    id: 'gitm_psy101_participation_1',
    courseId: 'crs_psy101',
    categoryId: 'gcat_psy101_participation',
    name: 'Discussion Participation',
    pointsPossible: 100,
    dueAt: '2026-05-15T23:59:00.000Z',
  },
  // PSY101 — Final Exam: an item with no grade row, so the category cannot resolve until it is graded.
  {
    id: 'gitm_psy101_final_1',
    courseId: 'crs_psy101',
    categoryId: 'gcat_psy101_final',
    name: 'Comprehensive Final Assessment',
    pointsPossible: 100,
    dueAt: '2026-06-15T23:59:00.000Z',
  },

  // SOC101 — Assignments: 46/50 = 92%
  {
    id: 'gitm_soc101_assignment_1',
    courseId: 'crs_soc101',
    categoryId: 'gcat_soc101_assignments',
    name: 'Assignment 1: Durkheim on Social Facts',
    pointsPossible: 50,
    dueAt: '2026-04-24T23:59:00.000Z',
  },
  // SOC101 — Quizzes: 179/200 = 89.5%
  {
    id: 'gitm_soc101_quiz_1',
    courseId: 'crs_soc101',
    categoryId: 'gcat_soc101_quizzes',
    name: 'Units 1–2 Quiz',
    pointsPossible: 200,
    dueAt: '2026-05-08T23:59:00.000Z',
  },

  // MAT201 — Homework: 42/50 = 84%
  {
    id: 'gitm_mat201_homework_1',
    courseId: 'crs_mat201',
    categoryId: 'gcat_mat201_homework',
    name: 'Homework Set 1: Vector Spaces',
    pointsPossible: 50,
    dueAt: '2026-04-20T23:59:00.000Z',
  },
  // MAT201 — Midterm: 86/100 = 86%
  {
    id: 'gitm_mat201_midterm_1',
    courseId: 'crs_mat201',
    categoryId: 'gcat_mat201_midterm',
    name: 'Midterm Exam',
    pointsPossible: 100,
    dueAt: '2026-05-11T23:59:00.000Z',
  },
]

export const grades: readonly Grade[] = [
  {
    id: 'grd_psy101_assignment_1',
    userId: CURRENT_USER_ID,
    gradeItemId: 'gitm_psy101_assignment_1',
    points: 38,
    feedback: 'In-depth analysis, well cited.',
    gradedAt: '2026-04-24T09:00:00.000Z',
  },
  {
    id: 'grd_psy101_assignment_2',
    userId: CURRENT_USER_ID,
    gradeItemId: 'gitm_psy101_assignment_2',
    points: 50,
    feedback: 'Strong proposal; tighten the methods section next time.',
    gradedAt: '2026-05-08T09:00:00.000Z',
  },
  {
    id: 'grd_psy101_quiz_1',
    userId: CURRENT_USER_ID,
    gradeItemId: 'gitm_psy101_quiz_1',
    points: 18,
    feedback: 'Missed one question on operational definitions.',
    gradedAt: '2026-04-28T09:00:00.000Z',
  },
  {
    id: 'grd_psy101_participation_1',
    userId: CURRENT_USER_ID,
    gradeItemId: 'gitm_psy101_participation_1',
    points: 87,
    feedback: 'Consistent, thoughtful contributions.',
    gradedAt: '2026-05-16T09:00:00.000Z',
  },

  {
    id: 'grd_soc101_assignment_1',
    userId: CURRENT_USER_ID,
    gradeItemId: 'gitm_soc101_assignment_1',
    points: 46,
    feedback: 'Clear grasp of Durkheim; watch your citations.',
    gradedAt: '2026-04-25T09:00:00.000Z',
  },
  {
    id: 'grd_soc101_quiz_1',
    userId: CURRENT_USER_ID,
    gradeItemId: 'gitm_soc101_quiz_1',
    points: 179,
    feedback: 'Excellent recall across both units.',
    gradedAt: '2026-05-09T09:00:00.000Z',
  },

  {
    id: 'grd_mat201_homework_1',
    userId: CURRENT_USER_ID,
    gradeItemId: 'gitm_mat201_homework_1',
    points: 42,
    feedback: 'Two sign errors in the span proofs.',
    gradedAt: '2026-04-21T09:00:00.000Z',
  },
  {
    id: 'grd_mat201_midterm_1',
    userId: CURRENT_USER_ID,
    gradeItemId: 'gitm_mat201_midterm_1',
    points: 86,
    feedback: 'Solid work; review LU decomposition before the final.',
    gradedAt: '2026-05-12T09:00:00.000Z',
  },

  // Carl's single mark, on an item Donna also sat. Deliberately a different
  // score on a different subset: a query that leaked her rows into his
  // gradebook would show five items and a B+.
  {
    id: 'grd_carl_psy101_quiz_1',
    userId: 'usr_carl',
    gradeItemId: 'gitm_psy101_quiz_1',
    points: 14,
    feedback: 'Review the section on operational definitions.',
    gradedAt: '2026-04-28T09:00:00.000Z',
  },
]

export const gradingSchemes: readonly GradingScheme[] = [
  {
    id: 'gsc_standard',
    orgId: ORG_ID,
    name: 'Standard letter scale',
    bands: [
      { letter: 'A', min: 93, isPassing: true },
      { letter: 'A−', min: 90, isPassing: true },
      { letter: 'B+', min: 87, isPassing: true },
      { letter: 'B', min: 83, isPassing: true },
      { letter: 'B−', min: 80, isPassing: true },
      { letter: 'C+', min: 77, isPassing: true },
      { letter: 'C', min: 73, isPassing: true },
      { letter: 'C−', min: 70, isPassing: true },
      { letter: 'D+', min: 67, isPassing: true },
      { letter: 'D', min: 63, isPassing: true },
      { letter: 'D−', min: 60, isPassing: true },
      { letter: 'F', min: 0, isPassing: false },
    ],
  },
]
