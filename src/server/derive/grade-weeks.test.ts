import { describe, expect, it } from 'vitest'
import { gradeCategories, gradeItems, grades, gradingSchemes } from '@/fixtures/assessment'
import { terms } from '@/fixtures/catalog'
import type { Grade, GradeCategory, GradeItem } from '@/fixtures/types'
import { groupItemsIntoWeeks, passingFloor } from './grade-weeks'

const scheme = gradingSchemes[0]!

describe('passingFloor', () => {
  it('is the lowest floor among the passing bands', () => {
    expect(passingFloor(scheme)).toBe(60)
  })

  it('ignores band order rather than assuming the last band fails', () => {
    const reversed = { ...scheme, bands: [...scheme.bands].reverse() }
    expect(passingFloor(reversed)).toBe(60)
  })

  it('is unreachable when nothing passes, so no score is credited by accident', () => {
    const none = { ...scheme, bands: scheme.bands.map((b) => ({ ...b, isPassing: false })) }
    expect(passingFloor(none)).toBe(Number.POSITIVE_INFINITY)
  })
})

const TERM_START = terms[0]!.startsOn // '2026-04-06', a Monday

/** Generic so the element type survives the filter and no cast is needed. */
const psy = <T extends { courseId: string }>(list: readonly T[]): T[] =>
  list.filter((r) => r.courseId === 'crs_psy101')

const psyWeeks = () =>
  groupItemsIntoWeeks(psy(gradeItems), psy(gradeCategories), grades, scheme, TERM_START)

describe('groupItemsIntoWeeks', () => {
  it('numbers weeks from the term start, Monday to Sunday', () => {
    // Term starts Mon 6 Apr. Items fall on 20 Apr, 27 Apr, 4 May, 15 May, 15 Jun.
    expect(psyWeeks().map((w) => w.weekNumber)).toEqual([3, 4, 5, 6, 11])
  })

  it('renders no week for a stretch of term with nothing due', () => {
    // Weeks 1, 2, 7 through 10 have no grade items and must not appear. The
    // source design gives weeks 2 and 3 a stored percentage over an empty
    // item list — a number with nothing behind it.
    expect(psyWeeks().map((w) => w.weekNumber)).not.toContain(1)
    expect(psyWeeks().map((w) => w.weekNumber)).not.toContain(7)
  })

  it('derives each item’s percentage from its points, not from a stored field', () => {
    const week3 = psyWeeks().find((w) => w.weekNumber === 3)!
    const item = week3.items[0]!
    expect(item.points).toBe(38)
    expect(item.pointsPossible).toBe(40)
    expect(item.percent).toBe(95)
    expect(item.rangeLabel).toBe('0 - 40')
  })

  it('labels an item with the weight of the category it belongs to', () => {
    const week3 = psyWeeks().find((w) => w.weekNumber === 3)!
    expect(week3.items[0]!.categoryName).toBe('Assignments')
    expect(week3.items[0]!.weightLabel).toBe('40%')
  })

  it('leaves an ungraded item pending rather than scoring it zero', () => {
    const week11 = psyWeeks().find((w) => w.weekNumber === 11)!
    const final = week11.items[0]!
    expect(final.points).toBeNull()
    expect(final.percent).toBeNull()
    expect(final.isPassing).toBeNull()
  })

  it('leaves a week of only ungraded items pending too', () => {
    const week11 = psyWeeks().find((w) => w.weekNumber === 11)!
    expect(week11.percent).toBeNull()
    expect(week11.isPassing).toBeNull()
  })

  it('scores a week from the points of its graded items', () => {
    const week3 = psyWeeks().find((w) => w.weekNumber === 3)!
    expect(week3.percent).toBe(95)
    expect(week3.isPassing).toBe(true)
    // Not hardcoded true: the ungraded-item case below pins isPassing: null
    // for the same field, so a constant true wouldn't survive this file.
    expect(week3.items[0]!.isPassing).toBe(true)
  })

  it('sums points across a week’s items rather than averaging their percentages', () => {
    // Built by hand, not from the fixtures: no PSY101 week holds more than one
    // graded item, so a points-weighted ratio and a plain mean of item
    // percentages agree on every week the fixture-backed tests above exercise
    // — a mean-of-percentages implementation would pass all of them
    // undetected. A 10-point item scored 9 (90%) and a 100-point item scored
    // 20 (20%) in the same week pull the two answers far enough apart that no
    // rounding question arises: 29/110 ≈ 26.36% points-based versus 55% as a
    // mean of the two item percentages.
    const category: GradeCategory = { id: 'gcat_x', courseId: 'crs_x', name: 'X', weight: 100 }
    const items: GradeItem[] = [
      {
        id: 'gitm_x_1',
        courseId: 'crs_x',
        categoryId: 'gcat_x',
        name: 'Small',
        pointsPossible: 10,
        dueAt: '2026-04-20T23:59:00.000Z',
      },
      {
        id: 'gitm_x_2',
        courseId: 'crs_x',
        categoryId: 'gcat_x',
        name: 'Large',
        pointsPossible: 100,
        dueAt: '2026-04-21T23:59:00.000Z',
      },
    ]
    const itemGrades: Grade[] = [
      { id: 'grd_x_1', userId: 'usr_x', gradeItemId: 'gitm_x_1', points: 9, feedback: '', gradedAt: '2026-04-22T00:00:00.000Z' },
      { id: 'grd_x_2', userId: 'usr_x', gradeItemId: 'gitm_x_2', points: 20, feedback: '', gradedAt: '2026-04-22T00:00:00.000Z' },
    ]
    const weeks = groupItemsIntoWeeks(items, [category], itemGrades, scheme, TERM_START)
    const week = weeks.find((w) => w.weekNumber === 3)!
    expect(week.percent).toBeCloseTo((29 * 100) / 110)
  })

  it('passes a week from its aggregate percent even when one of its items does not pass on its own', () => {
    // Built by hand: this needs a week whose aggregate crosses the floor while
    // one of its items doesn't, which no fixture week can produce (every
    // PSY101 week here has one item, and no fixture week has items that
    // disagree about passing). Whenever a week's items all agree, an AND of
    // their own `isPassing` flags gives the same answer as recomputing from
    // the aggregate — which is why that alternative went unnoticed. A
    // 100-point item scored 100 and a 100-point item scored 55, against this
    // scheme's 60 floor: the aggregate is 155/200 = 77.5%, which passes, while
    // the 55-point item does not pass on its own.
    const category: GradeCategory = { id: 'gcat_z', courseId: 'crs_z', name: 'Z', weight: 100 }
    const items: GradeItem[] = [
      {
        id: 'gitm_z_1',
        courseId: 'crs_z',
        categoryId: 'gcat_z',
        name: 'Strong',
        pointsPossible: 100,
        dueAt: '2026-04-20T23:59:00.000Z',
      },
      {
        id: 'gitm_z_2',
        courseId: 'crs_z',
        categoryId: 'gcat_z',
        name: 'Weak',
        pointsPossible: 100,
        dueAt: '2026-04-21T23:59:00.000Z',
      },
    ]
    const itemGrades: Grade[] = [
      { id: 'grd_z_1', userId: 'usr_z', gradeItemId: 'gitm_z_1', points: 100, feedback: '', gradedAt: '2026-04-22T00:00:00.000Z' },
      { id: 'grd_z_2', userId: 'usr_z', gradeItemId: 'gitm_z_2', points: 55, feedback: '', gradedAt: '2026-04-22T00:00:00.000Z' },
    ]
    const weeks = groupItemsIntoWeeks(items, [category], itemGrades, scheme, TERM_START)
    const week = weeks.find((w) => w.weekNumber === 3)!
    expect(week.isPassing).toBe(true)
    expect(week.items.find((i) => i.id === 'gitm_z_2')!.isPassing).toBe(false)
  })

  it('fails a week that falls under the scheme’s passing floor', () => {
    const failing = grades.map((g) =>
      g.gradeItemId === 'gitm_psy101_assignment_1' ? { ...g, points: 4 } : g,
    )
    const weeks = groupItemsIntoWeeks(psy(gradeItems), psy(gradeCategories), failing, scheme, TERM_START)
    const week3 = weeks.find((w) => w.weekNumber === 3)!
    expect(week3.percent).toBe(10)
    expect(week3.isPassing).toBe(false)
  })

  it('orders weeks by number, whatever order the items arrive in', () => {
    const reversed = [...psy(gradeItems)].reverse()
    const weeks = groupItemsIntoWeeks(reversed, psy(gradeCategories), grades, scheme, TERM_START)
    expect(weeks.map((w) => w.weekNumber)).toEqual([3, 4, 5, 6, 11])
  })

  it('drops an item whose category is not in the list it was given', () => {
    // A category filtered out by course must take its items with it, or one
    // course's gradebook grows another course's rows.
    const weeks = groupItemsIntoWeeks(psy(gradeItems), [], grades, scheme, TERM_START)
    expect(weeks).toEqual([])
  })
})
