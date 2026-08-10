import { describe, expect, it, vi } from 'vitest'
import { REFERENCE_NOW } from '@/fixtures/now'
import type {
  Course,
  Enrollment,
  Grade,
  Lesson,
  LessonProgress,
  Unit,
  User,
} from '@/fixtures/types'

// A learner who exists only for this file, enrolled in two courses in an
// order where the first — SOC101, ahead of MAT201 in catalog order — holds
// no marks for them at all, and the second does. `defaultGradebookCourseId`
// is supposed to prefer the marked course over the merely-first-enrolled
// one, but every real fixture learner makes the two agree: Donna's first
// enrolled course is also her first marked one, and Carl is enrolled in
// exactly one course, so neither can tell "prefers marks" apart from "picks
// whichever is enrolled first." This learner can.
const MARKPROBE_ENROLLMENTS = vi.hoisted((): Enrollment[] => [
  {
    id: 'enr_markprobe_soc101',
    userId: 'usr_markprobe',
    courseId: 'crs_soc101',
    role: 'student',
    enrolledAt: '2026-04-06T09:00:00.000Z',
  },
  {
    id: 'enr_markprobe_mat201',
    userId: 'usr_markprobe',
    courseId: 'crs_mat201',
    role: 'student',
    enrolledAt: '2026-04-06T09:00:00.000Z',
  },
])

const MARKPROBE_GRADES = vi.hoisted((): Grade[] => [
  {
    id: 'grd_markprobe_mat201_homework_1',
    userId: 'usr_markprobe',
    gradeItemId: 'gitm_mat201_homework_1',
    points: 40,
    feedback: '',
    gradedAt: '2026-04-22T09:00:00.000Z',
  },
])

vi.mock('@/fixtures/assessment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/fixtures/assessment')>()
  return { ...actual, grades: [...actual.grades, ...MARKPROBE_GRADES] }
})

// A course whose progress is entirely under this file's control, built to
// pin the exact boundary `statusLabel` turns on. No real fixture course
// reaches 100% for any learner — Donna tops out at 70% on PSY101, the only
// value this suite checked before — so nothing here could tell
// `progressPercent >= 100` apart from a threshold anywhere from 71 upward.
// A hundred required lessons, generated rather than hand-listed, gives two
// learners exact, round percentages: one who has finished all of them, and
// one who is one lesson short.
const COMPLETEPROBE_COURSE = vi.hoisted((): Course => ({
  id: 'crs_completeprobe',
  orgId: 'org_olive',
  termId: 'trm_2026_spring',
  code: 'CPL100',
  name: 'Completion Probe',
  tagline: 'Exists only to pin the statusLabel boundary',
}))

const COMPLETEPROBE_UNIT = vi.hoisted((): Unit => ({
  id: 'unit_completeprobe_1',
  courseId: 'crs_completeprobe',
  ordinal: 1,
  title: 'The only unit',
  release: { kind: 'immediate' },
}))

const COMPLETEPROBE_LESSONS = vi.hoisted((): Lesson[] =>
  Array.from({ length: 100 }, (_, i) => ({
    id: `lsn_completeprobe_${i + 1}`,
    unitId: 'unit_completeprobe_1',
    ordinal: i + 1,
    title: `Lesson ${i + 1}`,
    subtitle: '',
    kind: 'reading' as const,
    durationSeconds: 60,
    required: true,
  })),
)

const COMPLETEPROBE_ENROLLMENTS = vi.hoisted((): Enrollment[] => [
  {
    id: 'enr_completeprobe',
    userId: 'usr_completeprobe',
    courseId: 'crs_completeprobe',
    role: 'student',
    enrolledAt: '2026-04-06T09:00:00.000Z',
  },
  {
    id: 'enr_almostcompleteprobe',
    userId: 'usr_almostcompleteprobe',
    courseId: 'crs_completeprobe',
    role: 'student',
    enrolledAt: '2026-04-06T09:00:00.000Z',
  },
])

vi.mock('@/fixtures/catalog', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/fixtures/catalog')>()
  return {
    ...actual,
    courses: [...actual.courses, COMPLETEPROBE_COURSE],
    enrollments: [...actual.enrollments, ...MARKPROBE_ENROLLMENTS, ...COMPLETEPROBE_ENROLLMENTS],
  }
})

vi.mock('@/fixtures/content', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/fixtures/content')>()
  return {
    ...actual,
    units: [...actual.units, COMPLETEPROBE_UNIT],
    lessons: [...actual.lessons, ...COMPLETEPROBE_LESSONS],
  }
})

const COMPLETEPROBE_PROGRESS = vi.hoisted((): LessonProgress[] => {
  const completedAt = '2026-04-10T09:00:00.000Z'
  const finished = Array.from({ length: 100 }, (_, i) => ({
    id: `prg_completeprobe_${i + 1}`,
    userId: 'usr_completeprobe',
    lessonId: `lsn_completeprobe_${i + 1}`,
    positionSeconds: 60,
    completedAt,
  }))
  const oneShort = Array.from({ length: 99 }, (_, i) => ({
    id: `prg_almostcompleteprobe_${i + 1}`,
    userId: 'usr_almostcompleteprobe',
    lessonId: `lsn_completeprobe_${i + 1}`,
    positionSeconds: 60,
    completedAt,
  }))
  return [...finished, ...oneShort]
})

vi.mock('@/fixtures/progress', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/fixtures/progress')>()
  return { ...actual, lessonProgress: [...actual.lessonProgress, ...COMPLETEPROBE_PROGRESS] }
})

const COMPLETEPROBE_USERS = vi.hoisted((): User[] => [
  {
    id: 'usr_completeprobe',
    name: 'Complete Probe',
    initials: 'CP',
    email: 'complete.probe@olivelx.edu',
    program: 'Bachelor of Psychology Major',
  },
  {
    id: 'usr_almostcompleteprobe',
    name: 'Almost Probe',
    initials: 'AP',
    email: 'almost.probe@olivelx.edu',
    program: 'Bachelor of Psychology Major',
  },
])

vi.mock('@/fixtures/users', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/fixtures/users')>()
  return { ...actual, users: [...actual.users, ...COMPLETEPROBE_USERS] }
})

import { defaultGradebookCourseId, getGradebook } from './gradebook'

describe('defaultGradebookCourseId', () => {
  it('opens on a course that actually has marks in it', () => {
    // PHY101, PHI102 and POL101 have no grade categories at all; opening on
    // one would show an em-dash and no weeks.
    expect(defaultGradebookCourseId('usr_donna')).toBe('crs_psy101')
  })

  it('is null for a learner enrolled in nothing', () => {
    expect(defaultGradebookCourseId('usr_nobody')).toBeNull()
  })

  it('prefers a marked course over the merely-first-enrolled one', () => {
    // usr_markprobe is enrolled in SOC101 (first in catalog order, no marks
    // for this learner) and MAT201 (second, one mark). A version of this
    // function that returns the first enrolled course regardless of marks
    // would answer 'crs_soc101' here — the same wrong answer 'usr_donna'
    // above cannot distinguish, since her first enrolled course and her
    // first marked one are the same course.
    expect(defaultGradebookCourseId('usr_markprobe')).toBe('crs_mat201')
  })
})

describe('getGradebook', () => {
  it('refuses a course the learner is not enrolled in', async () => {
    expect(await getGradebook('usr_nobody', 'crs_psy101', REFERENCE_NOW)).toBeNull()
  })

  it('refuses a course a real, unenrolled learner is not enrolled in', async () => {
    // 'usr_nobody' above has no row in src/fixtures/users.ts at all, so it is
    // caught by getGradebook's "does this user exist" guard whether or not
    // the enrollment gate runs. usr_anisha is a real user with zero rows in
    // enrollments, and is the case that actually exercises the gate.
    expect(await getGradebook('usr_anisha', 'crs_psy101', REFERENCE_NOW)).toBeNull()
  })

  it('offers a tab per enrolled course and marks the one being shown', async () => {
    const view = (await getGradebook('usr_donna', 'crs_psy101', REFERENCE_NOW))!
    expect(view.tabs.map((t) => t.code)).toEqual([
      'PSY101',
      'SOC101',
      'MAT201',
      'PHY101',
      'PHI102',
      'POL101',
    ])
    expect(view.tabs.filter((t) => t.isCurrent).map((t) => t.code)).toEqual(['PSY101'])
  })

  it('carries the learner and course-level facts alongside the tabs', async () => {
    const view = (await getGradebook('usr_donna', 'crs_psy101', REFERENCE_NOW))!
    expect(view.courseName).toBe('Psychology 101')
    expect(view.learnerProgram).toBe('Bachelor of Psychology Major')
    // src/server/derive/parity.test.ts already pins PSY101 at 70% for Donna.
    expect(view.progressPercent).toBe(70)
    expect(view.statusLabel).toBe('In-progress')
  })

  it('labels a course Complete only once every required lesson is done', async () => {
    // usr_completeprobe has finished all hundred of crs_completeprobe's
    // required lessons.
    const view = (await getGradebook('usr_completeprobe', 'crs_completeprobe', REFERENCE_NOW))!
    expect(view.progressPercent).toBe(100)
    expect(view.statusLabel).toBe('Complete')
  })

  it('still reads In-progress one required lesson short of Complete', async () => {
    // usr_almostcompleteprobe has finished ninety-nine of the same hundred.
    // 70% (the only case checked above) leaves any threshold from 71 up
    // through 100 indistinguishable from the real one; 99% leaves only 100
    // itself.
    const view = (await getGradebook(
      'usr_almostcompleteprobe',
      'crs_completeprobe',
      REFERENCE_NOW,
    ))!
    expect(view.progressPercent).toBe(99)
    expect(view.statusLabel).toBe('In-progress')
  })

  it('derives the course letter rather than reading a stored one', async () => {
    const view = (await getGradebook('usr_donna', 'crs_psy101', REFERENCE_NOW))!
    expect(view.gradeLabel).toBe('B+')
  })

  it('shows an em-dash for a course with nothing graded', async () => {
    const view = (await getGradebook('usr_donna', 'crs_phy101', REFERENCE_NOW))!
    expect(view.gradeLabel).toBe('—')
    expect(view.weeks).toEqual([])
  })

  it('scores the course from the named learner’s grades and nobody else’s', async () => {
    // Carl is enrolled in PSY101 and has one mark on one item. A query
    // missing its owner filter would hand him Donna's five and her B+.
    const view = (await getGradebook('usr_carl', 'crs_psy101', REFERENCE_NOW))!
    expect(view.learnerName).toBe('Carl Winkel')
    expect(view.gradeLabel).not.toBe('B+')
    const graded = view.weeks.flatMap((w) => w.items).filter((i) => i.points !== null)
    expect(graded.map((i) => i.id)).toEqual(['gitm_psy101_quiz_1'])
  })

  it('scopes Carl’s own tabs to the one course he is enrolled in', async () => {
    // Donna is enrolled in every course, so her own tabs list above cannot
    // tell a version of getGradebook that lists every course, enrolled or
    // not, apart from one that actually filters — both give the same six
    // codes for her. Carl is enrolled in exactly one, so only his tabs can.
    const view = (await getGradebook('usr_carl', 'crs_psy101', REFERENCE_NOW))!
    expect(view.tabs.map((t) => t.code)).toEqual(['PSY101'])
  })

  it('carries one chain node per unit, in ordinal order', async () => {
    const view = (await getGradebook('usr_donna', 'crs_psy101', REFERENCE_NOW))!
    expect(view.chain.map((n) => n.ordinal)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    // src/server/derive/parity.test.ts already pins this exact state list
    // for PSY101 at REFERENCE_NOW.
    expect(view.chain.map((n) => n.state)).toEqual([
      'done',
      'done',
      'done',
      'done',
      'done',
      'current',
      'available',
      'locked',
    ])
  })

  it('groups this course’s items into weeks and no other course’s', async () => {
    const view = (await getGradebook('usr_donna', 'crs_psy101', REFERENCE_NOW))!
    expect(view.weeks.map((w) => w.weekNumber)).toEqual([3, 4, 5, 6, 11])
    const names = view.weeks.flatMap((w) => w.items.map((i) => i.name))
    expect(names.some((n) => n.includes('Durkheim'))).toBe(false)
  })
})
