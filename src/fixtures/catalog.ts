import type { Course, Enrollment, Term } from './types'

export const ORG_ID = 'org_olive'

export const terms: readonly Term[] = [
  { id: 'trm_2026_spring', name: '2026 Spring term', startsOn: '2026-04-06', endsOn: '2026-06-28' },
]

const term = 'trm_2026_spring'

export const courses: readonly Course[] = [
  {
    id: 'crs_psy101',
    orgId: ORG_ID,
    termId: term,
    code: 'PSY101',
    name: 'Psychology 101',
    tagline: 'The Mind, Behavior, and Modern Science',
  },
  {
    id: 'crs_soc101',
    orgId: ORG_ID,
    termId: term,
    code: 'SOC101',
    name: 'Sociology 101',
    tagline: 'Foundations of Social Thought',
  },
  {
    id: 'crs_mat201',
    orgId: ORG_ID,
    termId: term,
    code: 'MAT201',
    name: 'Mathematics',
    tagline: 'Linear Algebra & Discrete Maths',
  },
  {
    id: 'crs_phy101',
    orgId: ORG_ID,
    termId: term,
    code: 'PHY101',
    name: 'Physics 101',
    tagline: 'Introduction to Mechanics',
  },
  {
    id: 'crs_phi102',
    orgId: ORG_ID,
    termId: term,
    code: 'PHI102',
    name: 'Philosophy 102',
    tagline: 'Ethics & Aesthetics',
  },
  {
    id: 'crs_pol101',
    orgId: ORG_ID,
    termId: term,
    code: 'POL101',
    name: 'Political Science 101',
    tagline: 'Government, Power & Society',
  },
]

export const enrollments: readonly Enrollment[] = [
  ...courses.map((c): Enrollment => ({
    id: `enr_donna_${c.id}`,
    userId: 'usr_donna',
    courseId: c.id,
    role: 'student',
    enrolledAt: '2026-04-06T09:00:00.000Z',
  })),
  // A second learner in one shared course. Every query here is scoped to a
  // user, and with a single enrolled learner none of those scopes can be
  // shown to do anything.
  {
    id: 'enr_carl_crs_psy101',
    userId: 'usr_carl',
    courseId: 'crs_psy101',
    role: 'student',
    enrolledAt: '2026-04-06T09:00:00.000Z',
  },
  // An educator teaching two of the six, so a query that offered every course
  // to every educator would have something to get wrong.
  ...['crs_psy101', 'crs_soc101'].map((courseId): Enrollment => ({
    id: `enr_maya_${courseId}`,
    userId: 'usr_maya',
    courseId,
    role: 'instructor',
    enrolledAt: '2026-04-06T09:00:00.000Z',
  })),
]
