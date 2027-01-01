import { beforeAll, describe, expect, it, vi } from 'vitest'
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
// pin the exact boundary `isComplete` turns on. No real fixture course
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
  tagline: 'Exists only to pin the isComplete boundary',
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

// Two hundred required lessons, of which one learner has finished 199. That
// is the one ratio where the rounded percentage and the underlying fact
// disagree: 199/200 is 99.5, `Math.round` takes it to 100, and a status read
// off `progressPercent` announces a course the learner has a lesson left in
// as finished. The hundred-lesson course above cannot show this — every
// ratio it can produce rounds to the integer it already is.
const ROUNDPROBE_COURSE = vi.hoisted((): Course => ({
  id: 'crs_roundprobe',
  orgId: 'org_olive',
  termId: 'trm_2026_spring',
  code: 'RND100',
  name: 'Rounding Probe',
  tagline: 'Exists to separate the displayed percentage from the fact',
}))

const ROUNDPROBE_UNIT = vi.hoisted((): Unit => ({
  id: 'unit_roundprobe_1',
  courseId: 'crs_roundprobe',
  ordinal: 1,
  title: 'The only unit',
  release: { kind: 'immediate' },
}))

const ROUNDPROBE_LESSONS = vi.hoisted((): Lesson[] =>
  Array.from({ length: 200 }, (_, i) => ({
    id: `lsn_roundprobe_${i + 1}`,
    unitId: 'unit_roundprobe_1',
    ordinal: i + 1,
    title: `Lesson ${i + 1}`,
    subtitle: '',
    kind: 'reading' as const,
    durationSeconds: 60,
    required: true,
  })),
)

// A course with a unit and a lesson, none of it required. `deriveUnitStates`
// calls such a unit `done` — vacuously, so that an empty unit cannot deadlock
// the units released behind it — so a status derived from unit states alone
// reads this course as finished, beside a ring showing 0%. Nobody has
// completed anything here; there is nothing to complete.
const EMPTYPROBE_COURSE = vi.hoisted((): Course => ({
  id: 'crs_emptyprobe',
  orgId: 'org_olive',
  termId: 'trm_2026_spring',
  code: 'EMP100',
  name: 'Empty Probe',
  tagline: 'Exists to pin what a course with no required work reads as',
}))

const EMPTYPROBE_UNIT = vi.hoisted((): Unit => ({
  id: 'unit_emptyprobe_1',
  courseId: 'crs_emptyprobe',
  ordinal: 1,
  title: 'The only unit',
  release: { kind: 'immediate' },
}))

const EMPTYPROBE_LESSONS = vi.hoisted((): Lesson[] => [
  {
    id: 'lsn_emptyprobe_1',
    unitId: 'unit_emptyprobe_1',
    ordinal: 1,
    title: 'Optional reading',
    subtitle: '',
    kind: 'reading',
    durationSeconds: 60,
    required: false,
  },
])

const BOUNDARY_ENROLLMENTS = vi.hoisted((): Enrollment[] => [
  {
    id: 'enr_roundprobe',
    userId: 'usr_roundprobe',
    courseId: 'crs_roundprobe',
    role: 'student',
    enrolledAt: '2026-04-06T09:00:00.000Z',
  },
  {
    id: 'enr_emptyprobe',
    userId: 'usr_emptyprobe',
    courseId: 'crs_emptyprobe',
    role: 'student',
    enrolledAt: '2026-04-06T09:00:00.000Z',
  },
])

vi.mock('@/fixtures/catalog', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/fixtures/catalog')>()
  return {
    ...actual,
    courses: [...actual.courses, COMPLETEPROBE_COURSE, ROUNDPROBE_COURSE, EMPTYPROBE_COURSE],
    enrollments: [
      ...actual.enrollments,
      ...MARKPROBE_ENROLLMENTS,
      ...COMPLETEPROBE_ENROLLMENTS,
      ...BOUNDARY_ENROLLMENTS,
    ],
  }
})

vi.mock('@/fixtures/content', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/fixtures/content')>()
  return {
    ...actual,
    units: [...actual.units, COMPLETEPROBE_UNIT, ROUNDPROBE_UNIT, EMPTYPROBE_UNIT],
    lessons: [
      ...actual.lessons,
      ...COMPLETEPROBE_LESSONS,
      ...ROUNDPROBE_LESSONS,
      ...EMPTYPROBE_LESSONS,
    ],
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

const ROUNDPROBE_PROGRESS = vi.hoisted((): LessonProgress[] =>
  Array.from({ length: 199 }, (_, i) => ({
    id: `prg_roundprobe_${i + 1}`,
    userId: 'usr_roundprobe',
    lessonId: `lsn_roundprobe_${i + 1}`,
    positionSeconds: 60,
    completedAt: '2026-04-10T09:00:00.000Z',
  })),
)

vi.mock('@/fixtures/progress', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/fixtures/progress')>()
  return {
    ...actual,
    lessonProgress: [...actual.lessonProgress, ...COMPLETEPROBE_PROGRESS, ...ROUNDPROBE_PROGRESS],
  }
})

const COMPLETEPROBE_USERS = vi.hoisted((): User[] => [
  {
    id: 'usr_markprobe',
    name: 'Mark Probe',
    initials: 'MP',
    email: 'mark.probe@olivelx.edu',
    program: '',
    role: 'learner',
  },
  {
    id: 'usr_completeprobe',
    name: 'Complete Probe',
    initials: 'CP',
    email: 'complete.probe@olivelx.edu',
    program: 'Bachelor of Psychology Major',
    role: 'learner',
  },
  {
    id: 'usr_almostcompleteprobe',
    name: 'Almost Probe',
    initials: 'AP',
    email: 'almost.probe@olivelx.edu',
    program: 'Bachelor of Psychology Major',
    role: 'learner',
  },
  {
    id: 'usr_roundprobe',
    name: 'Round Probe',
    initials: 'RP',
    email: 'round.probe@olivelx.edu',
    program: 'Bachelor of Psychology Major',
    role: 'learner',
  },
  {
    id: 'usr_emptyprobe',
    name: 'Empty Probe',
    initials: 'EP',
    email: 'empty.probe@olivelx.edu',
    program: 'Bachelor of Psychology Major',
    role: 'learner',
  },
])

vi.mock('@/fixtures/users', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/fixtures/users')>()
  return { ...actual, users: [...actual.users, ...COMPLETEPROBE_USERS] }
})

import { gradesHref } from '@/lib/routes'
import { defaultGradebookCourseId, getGradebook } from './gradebook'
import { getDb, loadDemoDatabase } from '@/test/db'
import { gradeItems } from '@/db/schema'
import { eq } from 'drizzle-orm'

vi.mock('@/db/client', () => import('@/test/db'))
beforeAll(loadDemoDatabase)

describe('defaultGradebookCourseId', () => {
  it('opens on a course that actually has marks in it', async () => {
    // PHY101, PHI102 and POL101 have no grade categories at all; opening on
    // one would show an em-dash and no weeks.
    expect(await defaultGradebookCourseId('usr_donna')).toBe('crs_psy101')
  })

  it('is null for a learner enrolled in nothing', async () => {
    expect(await defaultGradebookCourseId('usr_nobody')).toBeNull()
  })

  it('prefers a marked course over the merely-first-enrolled one', async () => {
    // usr_markprobe is enrolled in SOC101 (first in catalog order, no marks
    // for this learner) and MAT201 (second, one mark). A version of this
    // function that returns the first enrolled course regardless of marks
    // would answer 'crs_soc101' here — the same wrong answer 'usr_donna'
    // above cannot distinguish, since her first enrolled course and her
    // first marked one are the same course.
    expect(await defaultGradebookCourseId('usr_markprobe')).toBe('crs_mat201')
  })
})

describe('getGradebook', () => {
  it('refuses a course the learner is not enrolled in', async () => {
    expect(await getGradebook('usr_nobody', 'crs_psy101', REFERENCE_NOW, 'UTC')).toBeNull()
  })

  it('refuses a course a real, unenrolled learner is not enrolled in', async () => {
    // 'usr_nobody' above has no row in src/fixtures/users.ts at all, so it is
    // caught by getGradebook's "does this user exist" guard whether or not
    // the enrollment gate runs. usr_anisha is a real user with zero rows in
    // enrollments, and is the case that actually exercises the gate.
    expect(await getGradebook('usr_anisha', 'crs_psy101', REFERENCE_NOW, 'UTC')).toBeNull()
  })

  it('offers a tab per enrolled course and marks the one being shown', async () => {
    const view = (await getGradebook('usr_donna', 'crs_psy101', REFERENCE_NOW, 'UTC'))!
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

  it('builds each tab’s link through the shared route helper', async () => {
    // The one URL shape on this screen with a query string to get wrong.
    // Asserted here so a hand-assembled second version of it cannot drift
    // from `gradesHref` without a test noticing.
    const view = (await getGradebook('usr_donna', 'crs_psy101', REFERENCE_NOW, 'UTC'))!
    expect(view.tabs.map((t) => t.href)).toContain(gradesHref('crs_soc101'))
  })

  it('carries the learner and course-level facts alongside the tabs', async () => {
    const view = (await getGradebook('usr_donna', 'crs_psy101', REFERENCE_NOW, 'UTC'))!
    expect(view.courseName).toBe('Psychology 101')
    expect(view.learnerProgram).toBe('Bachelor of Psychology Major')
    // src/server/derive/parity.test.ts already pins PSY101 at 70% for Donna.
    expect(view.progressPercent).toBe(70)
    expect(view.isComplete).toBe(false)
  })

  it('labels a course Complete only once every required lesson is done', async () => {
    // usr_completeprobe has finished all hundred of crs_completeprobe's
    // required lessons.
    const view = (await getGradebook(
      'usr_completeprobe',
      'crs_completeprobe',
      REFERENCE_NOW,
      'UTC',
    ))!
    expect(view.progressPercent).toBe(100)
    expect(view.isComplete).toBe(true)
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
      'UTC',
    ))!
    expect(view.progressPercent).toBe(99)
    expect(view.isComplete).toBe(false)
  })

  it('reads In-progress at 199 of 200, where the displayed percentage says 100', async () => {
    // The ring rounds to 100 and the label still says In-progress: the two
    // are answering different questions, and only one of them is a fact
    // about the learner's work. A status read off `progressPercent` cannot
    // tell this course apart from a finished one.
    const view = (await getGradebook('usr_roundprobe', 'crs_roundprobe', REFERENCE_NOW, 'UTC'))!
    expect(view.progressPercent).toBe(100)
    expect(view.isComplete).toBe(false)
  })

  it('does not call a course with no required work Complete', async () => {
    // crs_emptyprobe's one unit holds one lesson, not required, so the unit
    // is `done` the moment it is released and the chain is entirely `done`
    // for a learner who has opened nothing.
    const view = (await getGradebook('usr_emptyprobe', 'crs_emptyprobe', REFERENCE_NOW, 'UTC'))!
    expect(view.chain.map((n) => n.state)).toEqual(['done'])
    expect(view.progressPercent).toBe(0)
    expect(view.isComplete).toBe(false)
  })

  it('derives the course letter rather than reading a stored one', async () => {
    const view = (await getGradebook('usr_donna', 'crs_psy101', REFERENCE_NOW, 'UTC'))!
    expect(view.gradeLabel).toBe('B+')
  })

  it('shows an em-dash for a course with nothing graded', async () => {
    const view = (await getGradebook('usr_donna', 'crs_phy101', REFERENCE_NOW, 'UTC'))!
    expect(view.gradeLabel).toBe('—')
    expect(view.weeks).toEqual([])
  })

  it('scores the course from the named learner’s grades and nobody else’s', async () => {
    // Carl is enrolled in PSY101 and has one mark on one item. A query
    // missing its owner filter would hand him Donna's five and her B+.
    const view = (await getGradebook('usr_carl', 'crs_psy101', REFERENCE_NOW, 'UTC'))!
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
    const view = (await getGradebook('usr_carl', 'crs_psy101', REFERENCE_NOW, 'UTC'))!
    expect(view.tabs.map((t) => t.code)).toEqual(['PSY101'])
  })

  it('carries one chain node per unit, in ordinal order', async () => {
    const view = (await getGradebook('usr_donna', 'crs_psy101', REFERENCE_NOW, 'UTC'))!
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

  it('shows only items whose category belongs to this course', async () => {
    // `getGradebook` hands `groupItemsIntoWeeks` every grade item in the
    // fixture set and scopes only the categories, so the category join is
    // the single thing keeping another course's rows off this screen —
    // dropping its `if (!category) continue` fails here. Naming the whole
    // expected set rather than checking that one foreign item stayed out
    // catches a scope that lost an item it should have kept, too.
    const view = (await getGradebook('usr_donna', 'crs_psy101', REFERENCE_NOW, 'UTC'))!
    expect(view.weeks.map((w) => w.weekNumber)).toEqual([3, 4, 5, 6, 11])
    expect(view.weeks.flatMap((w) => w.items.map((i) => i.id))).toEqual([
      'gitm_psy101_assignment_1',
      'gitm_psy101_quiz_1',
      'gitm_psy101_assignment_2',
      'gitm_psy101_participation_1',
      'gitm_psy101_final_1',
    ])
  })

  // Last, because it moves a due date.
  it('puts an item in the week of its due date where the institution is', async () => {
    // 23:59 on the last Sunday of week 3 in New York, and Monday of week 4 in UTC.
    const id = 'gitm_psy101_assignment_1'
    await getDb()
      .update(gradeItems)
      .set({ dueAt: '2026-04-27T03:59:00.000Z' })
      .where(eq(gradeItems.id, id))
    const weekIn = async (zone: string) =>
      (await getGradebook('usr_donna', 'crs_psy101', REFERENCE_NOW, zone))!.weeks.find((w) =>
        w.items.some((i) => i.id === id),
      )!.weekNumber
    expect(await weekIn('America/New_York')).toBe(3)
    expect(await weekIn('UTC')).toBe(4)
  })
})
