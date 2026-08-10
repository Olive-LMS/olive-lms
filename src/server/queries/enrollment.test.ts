import { describe, expect, it, vi } from 'vitest'
import { REFERENCE_NOW } from '@/fixtures/now'
import type { Unit } from '@/fixtures/types'

// A course that exists only for this file, authored deliberately out of
// ordinal order (C, A, B) — proving `unitStatesFor` sorts requires source
// data that isn't already sorted, and every real course in
// `src/fixtures/content.ts` already lists its units ordinal-ascending, so no
// call against real fixture data could ever tell a sorted result from an
// unsorted one. `unitStatesFor` sorts by `ordinal`, not by array position, so
// reordering the real fixture's declarations would not even change what a
// consumer like `course-list.test.ts` sees — but it would still be real
// production data reordered to serve one test's own needs. Mocking
// `@/fixtures/content` — merging these three units in alongside the real
// ones via `importOriginal` — proves the sort in isolation without moving a
// single line in the fixture file itself.
const OUT_OF_ORDER_UNITS = vi.hoisted((): Unit[] => [
  {
    id: 'unit_sortprobe_c',
    courseId: 'crs_sortprobe',
    ordinal: 3,
    title: 'C',
    release: { kind: 'immediate' },
  },
  {
    id: 'unit_sortprobe_a',
    courseId: 'crs_sortprobe',
    ordinal: 1,
    title: 'A',
    release: { kind: 'immediate' },
  },
  {
    id: 'unit_sortprobe_b',
    courseId: 'crs_sortprobe',
    ordinal: 2,
    title: 'B',
    release: { kind: 'immediate' },
  },
])

vi.mock('@/fixtures/content', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/fixtures/content')>()
  return { ...actual, units: [...actual.units, ...OUT_OF_ORDER_UNITS] }
})

import { enrolledCourseIds, isEnrolled, unitStatesFor } from './enrollment'

describe('enrolledCourseIds', () => {
  it('returns every course the learner is enrolled in', () => {
    expect(enrolledCourseIds('usr_donna').size).toBe(6)
  })

  it('returns nothing for someone enrolled in nothing', () => {
    expect(enrolledCourseIds('usr_nobody').size).toBe(0)
  })

  it('returns one learner’s courses, not every enrolled course', () => {
    // Donna's own count cannot show the `userId` filter doing anything: she
    // is enrolled in all six courses, so dropping the filter still answers
    // six for her — the other enrollment row names a course she already
    // holds. Carl is enrolled in exactly one, which is the only count in
    // this fixture set the two implementations disagree on.
    expect(enrolledCourseIds('usr_carl').size).toBe(1)
  })
})

describe('isEnrolled', () => {
  it('is true for an enrolled course and false for an unknown one', () => {
    expect(isEnrolled('usr_donna', 'crs_psy101')).toBe(true)
    expect(isEnrolled('usr_donna', 'crs_nothing')).toBe(false)
  })

  it('is false for a real course this learner alone is not enrolled in', () => {
    // A check that read only `courseId` would answer true for SOC101 here,
    // since Donna holds a row for it. Both assertions above use the one
    // learner enrolled everywhere, where such a check agrees with the
    // correct one on every course that exists.
    expect(isEnrolled('usr_carl', 'crs_psy101')).toBe(true)
    expect(isEnrolled('usr_carl', 'crs_soc101')).toBe(false)
  })
})

describe('unitStatesFor', () => {
  it('orders units by ordinal and resolves a state for each', () => {
    const { units, states } = unitStatesFor('crs_psy101', 'usr_donna', REFERENCE_NOW)
    expect(units.map((u) => u.ordinal)).toEqual(
      [...units.map((u) => u.ordinal)].sort((a, b) => a - b),
    )
    for (const unit of units) expect(states[unit.id], unit.id).toBeDefined()
  })

  it('resolves states from the named learner’s progress, not everyone’s', () => {
    const mine = unitStatesFor('crs_psy101', 'usr_donna', REFERENCE_NOW)
    const stranger = unitStatesFor('crs_psy101', 'usr_nobody', REFERENCE_NOW)
    expect(mine.states).not.toEqual(stranger.states)
  })

  it('returns nothing for a course with no units', () => {
    expect(unitStatesFor('crs_nothing', 'usr_donna', REFERENCE_NOW).units).toEqual([])
  })

  it('sorts units by ordinal even when the source data is not, unlike the case above', () => {
    // `crs_psy101` above can't prove this: its units are already ordinal-
    // ascending in `src/fixtures/content.ts`, so a version of `unitStatesFor`
    // with no sort at all would pass that assertion too. `crs_sortprobe`
    // exists (mocked in above `@/fixtures/content`) specifically authored out
    // of order — C, A, B — so only a real sort produces ascending output here.
    const { units } = unitStatesFor('crs_sortprobe', 'usr_donna', REFERENCE_NOW)
    expect(units.map((u) => u.id)).toEqual([
      'unit_sortprobe_a',
      'unit_sortprobe_b',
      'unit_sortprobe_c',
    ])
    expect(units.map((u) => u.ordinal)).toEqual([1, 2, 3])
  })
})
