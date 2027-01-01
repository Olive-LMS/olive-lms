import { describe, expect, it } from 'vitest'
import { gradeCategories, gradeItems, grades, gradingSchemes } from '@/fixtures/assessment'
import { terms } from '@/fixtures/catalog'
import type { Grade, GradeCategory, GradeItem } from '@/fixtures/types'
import { CURRENT_USER_ID } from '@/fixtures/users'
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

/**
 * Scopes fixture grade rows to the learner these tests are actually about.
 * `groupItemsIntoWeeks` keys grades by `gradeItemId` in a `Map`, and
 * `src/fixtures/assessment.ts` carries a second learner's row on
 * `gitm_psy101_quiz_1`, the same item Donna's own mark is on — an
 * unfiltered `grades` array lets that row silently overwrite hers for that
 * item's week, the same owner-scoping every production query in this
 * codebase already applies before calling functions exactly like this one.
 */
const mine = <T extends { userId: string }>(list: readonly T[]): T[] =>
  list.filter((r) => r.userId === CURRENT_USER_ID)

const psyWeeks = () =>
  groupItemsIntoWeeks(
    psy(gradeItems),
    psy(gradeCategories),
    mine(grades),
    scheme,
    TERM_START,
    'UTC',
  )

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

  it('draws the week boundary at Monday 00:00 UTC, not a moment before or after it', () => {
    // The calendar-day arithmetic that keeps this correct under any reader's
    // timezone still has to land on the right side of the boundary itself.
    // A due date thirty minutes before Monday 00:00 UTC and one thirty
    // minutes after it are one hour apart and belong to different weeks —
    // Sunday 12 April is the last day of week 1, Monday 13 April the first
    // day of week 2.
    const category: GradeCategory = { id: 'gcat_b', courseId: 'crs_b', name: 'B', weight: 100 }
    const items: GradeItem[] = [
      {
        id: 'gitm_b_1',
        courseId: 'crs_b',
        categoryId: 'gcat_b',
        name: 'JustBefore',
        pointsPossible: 10,
        dueAt: '2026-04-12T23:30:00.000Z',
      },
      {
        id: 'gitm_b_2',
        courseId: 'crs_b',
        categoryId: 'gcat_b',
        name: 'JustAfter',
        pointsPossible: 10,
        dueAt: '2026-04-13T00:30:00.000Z',
      },
    ]
    const weeks = groupItemsIntoWeeks(items, [category], [], scheme, TERM_START, 'UTC')
    expect(weeks.find((w) => w.weekNumber === 1)!.items.map((i) => i.id)).toEqual(['gitm_b_1'])
    expect(weeks.find((w) => w.weekNumber === 2)!.items.map((i) => i.id)).toEqual(['gitm_b_2'])
  })

  it('draws that boundary at midnight where the institution is', () => {
    const category: GradeCategory = { id: 'gcat_z', courseId: 'crs_z', name: 'Z', weight: 100 }
    const weekOf = (dueAt: string, timeZone: string) => {
      const item = { id: 'gitm_z', courseId: 'crs_z', categoryId: 'gcat_z', name: 'Z' }
      const items: GradeItem[] = [{ ...item, pointsPossible: 10, dueAt }]
      return groupItemsIntoWeeks(items, [category], [], scheme, TERM_START, timeZone)[0]!.weekNumber
    }
    // Sunday 12 April, at 23:59 and then a minute later, by each zone's clocks.
    expect(weekOf('2026-04-13T02:29:00.000Z', 'America/St_Johns')).toBe(1)
    expect(weekOf('2026-04-13T02:30:00.000Z', 'America/St_Johns')).toBe(2)
    expect(weekOf('2026-04-12T18:14:00.000Z', 'Asia/Kathmandu')).toBe(1)
    expect(weekOf('2026-04-12T18:15:00.000Z', 'Asia/Kathmandu')).toBe(2)
  })

  it('derives each item’s percentage from its points, not from a stored field', () => {
    const week3 = psyWeeks().find((w) => w.weekNumber === 3)!
    const item = week3.items[0]!
    expect(item.points).toBe(38)
    expect(item.pointsPossible).toBe(40)
    expect(item.percent).toBe(95)
    // Neither is asserted anywhere else in this file — a hardcoded
    // `feedback: null` or a `name` swapped for the category's own name would
    // both pass every other test here.
    expect(item.name).toBe('Assignment 1: Case Study Analysis')
    expect(item.feedback).toBe('In-depth analysis, well cited.')
  })

  it('labels an item with the weight of the category it belongs to', () => {
    const week3 = psyWeeks().find((w) => w.weekNumber === 3)!
    expect(week3.items[0]!.categoryName).toBe('Assignments')
    expect(week3.items[0]!.weight).toBe(40)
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

  it('passes an item and its week exactly at the scheme’s floor, not only above it', () => {
    // Every score elsewhere in this file sits far from 60, this scheme's own
    // floor — flipping both `>=` comparisons in grade-weeks.ts to `>` still
    // passes all of them, because none happens to land on the one value
    // where `>=` and `>` disagree. A 100-point item scored exactly 60 does.
    const category: GradeCategory = { id: 'gcat_f', courseId: 'crs_f', name: 'F', weight: 100 }
    const items: GradeItem[] = [
      {
        id: 'gitm_f_1',
        courseId: 'crs_f',
        categoryId: 'gcat_f',
        name: 'AtFloor',
        pointsPossible: 100,
        dueAt: '2026-04-20T23:59:00.000Z',
      },
    ]
    const itemGrades: Grade[] = [
      {
        id: 'grd_f_1',
        userId: 'usr_f',
        gradeItemId: 'gitm_f_1',
        points: 60,
        feedback: '',
        gradedAt: '2026-04-22T00:00:00.000Z',
      },
    ]
    const weeks = groupItemsIntoWeeks(items, [category], itemGrades, scheme, TERM_START, 'UTC')
    const week = weeks.find((w) => w.weekNumber === 3)!
    expect(week.items[0]!.isPassing).toBe(true)
    expect(week.isPassing).toBe(true)
  })

  it('sums points across a week’s items — even across categories — rather than averaging their percentages', () => {
    // Built by hand, not from the fixtures: no PSY101 week holds more than one
    // graded item, so a points-weighted ratio and a plain mean of item
    // percentages agree on every week the fixture-backed tests above exercise
    // — a mean-of-percentages implementation would pass all of them
    // undetected. A 10-point item scored 9 (90%) and a 100-point item scored
    // 20 (20%) in the same week pull the two answers far enough apart that no
    // rounding question arises: 29/110 ≈ 26.36% points-based versus 55% as a
    // mean of the two item percentages. The two items also carry different
    // categories, unlike every other multi-item week in this file — a week
    // spans categories rather than belonging to one, and restricting
    // aggregation to whichever category the first item happens to carry
    // would otherwise pass undetected too.
    const categoryA: GradeCategory = { id: 'gcat_x_a', courseId: 'crs_x', name: 'XA', weight: 50 }
    const categoryB: GradeCategory = { id: 'gcat_x_b', courseId: 'crs_x', name: 'XB', weight: 50 }
    const items: GradeItem[] = [
      {
        id: 'gitm_x_1',
        courseId: 'crs_x',
        categoryId: 'gcat_x_a',
        name: 'Small',
        pointsPossible: 10,
        dueAt: '2026-04-20T23:59:00.000Z',
      },
      {
        id: 'gitm_x_2',
        courseId: 'crs_x',
        categoryId: 'gcat_x_b',
        name: 'Large',
        pointsPossible: 100,
        dueAt: '2026-04-21T23:59:00.000Z',
      },
    ]
    const itemGrades: Grade[] = [
      {
        id: 'grd_x_1',
        userId: 'usr_x',
        gradeItemId: 'gitm_x_1',
        points: 9,
        feedback: '',
        gradedAt: '2026-04-22T00:00:00.000Z',
      },
      {
        id: 'grd_x_2',
        userId: 'usr_x',
        gradeItemId: 'gitm_x_2',
        points: 20,
        feedback: '',
        gradedAt: '2026-04-22T00:00:00.000Z',
      },
    ]
    const weeks = groupItemsIntoWeeks(
      items,
      [categoryA, categoryB],
      itemGrades,
      scheme,
      TERM_START,
      'UTC',
    )
    const week = weeks.find((w) => w.weekNumber === 3)!
    expect(week.percent).toBeCloseTo((29 * 100) / 110)
  })

  it('sums possible points over only its graded items, not every item due that week', () => {
    // Every multi-item week built above has all its items graded (or, for
    // week 11, all of them ungraded) — neither exercises a week with both,
    // the ordinary shape of a live term. Summing every item's
    // `pointsPossible` into the denominator, graded or not, silently
    // understates an in-progress percentage: 50/100 alone reads 50%; with an
    // ungraded 100-point item's possible points folded into the same total,
    // the same 50 earned points would read 25%.
    const category: GradeCategory = { id: 'gcat_m', courseId: 'crs_m', name: 'M', weight: 100 }
    const items: GradeItem[] = [
      {
        id: 'gitm_m_1',
        courseId: 'crs_m',
        categoryId: 'gcat_m',
        name: 'Graded',
        pointsPossible: 100,
        dueAt: '2026-04-20T23:59:00.000Z',
      },
      {
        id: 'gitm_m_2',
        courseId: 'crs_m',
        categoryId: 'gcat_m',
        name: 'Ungraded',
        pointsPossible: 100,
        dueAt: '2026-04-21T23:59:00.000Z',
      },
    ]
    const itemGrades: Grade[] = [
      {
        id: 'grd_m_1',
        userId: 'usr_m',
        gradeItemId: 'gitm_m_1',
        points: 50,
        feedback: '',
        gradedAt: '2026-04-22T00:00:00.000Z',
      },
    ]
    const weeks = groupItemsIntoWeeks(items, [category], itemGrades, scheme, TERM_START, 'UTC')
    const week = weeks.find((w) => w.weekNumber === 3)!
    expect(week.percent).toBe(50)
  })

  it('keeps an item’s percentage exact rather than rounding it', () => {
    // 50/60 ≈ 83.33% is the only non-whole-number item percentage anywhere
    // in these fixtures, and week 3's single item (95%) is the only item
    // percentage this file otherwise reads at the item level — a whole
    // number survives a hidden `Math.round` without proving anything.
    // Assignment 2 is due 4 May, which falls in week 5.
    const week5 = psyWeeks().find((w) => w.weekNumber === 5)!
    expect(week5.items[0]!.percent).toBeCloseTo((50 * 100) / 60, 10)
  })

  it('leaves percent null for a zero-point item rather than dividing by zero', () => {
    // Nothing in the fixtures has pointsPossible: 0, so both zero-possible
    // guards in grade-weeks.ts — the item-level one and the week-level one
    // that sits beside it — are unreached by every other test in this file.
    const category: GradeCategory = { id: 'gcat_zp', courseId: 'crs_zp', name: 'ZP', weight: 100 }
    const items: GradeItem[] = [
      {
        id: 'gitm_zp_1',
        courseId: 'crs_zp',
        categoryId: 'gcat_zp',
        name: 'Zero',
        pointsPossible: 0,
        dueAt: '2026-04-20T23:59:00.000Z',
      },
    ]
    const itemGrades: Grade[] = [
      {
        id: 'grd_zp_1',
        userId: 'usr_zp',
        gradeItemId: 'gitm_zp_1',
        points: 0,
        feedback: '',
        gradedAt: '2026-04-22T00:00:00.000Z',
      },
    ]
    const weeks = groupItemsIntoWeeks(items, [category], itemGrades, scheme, TERM_START, 'UTC')
    const week = weeks.find((w) => w.weekNumber === 3)!
    expect(week.items[0]!.percent).toBeNull()
    expect(week.percent).toBeNull()
  })

  it('passes a week from its aggregate percent even when one of its items does not pass on its own', () => {
    // Built by hand: this needs a week whose aggregate crosses the floor while
    // one of its items doesn't, which no fixture week can produce (every
    // PSY101 week here has one item, and no fixture week has items that
    // disagree about passing). Whenever a week's items all agree, an AND of
    // their own `isPassing` flags gives the same answer as recomputing from
    // the aggregate — which is why that alternative would go undetected by
    // any test built from such a week. A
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
      {
        id: 'grd_z_1',
        userId: 'usr_z',
        gradeItemId: 'gitm_z_1',
        points: 100,
        feedback: '',
        gradedAt: '2026-04-22T00:00:00.000Z',
      },
      {
        id: 'grd_z_2',
        userId: 'usr_z',
        gradeItemId: 'gitm_z_2',
        points: 55,
        feedback: '',
        gradedAt: '2026-04-22T00:00:00.000Z',
      },
    ]
    const weeks = groupItemsIntoWeeks(items, [category], itemGrades, scheme, TERM_START, 'UTC')
    const week = weeks.find((w) => w.weekNumber === 3)!
    expect(week.isPassing).toBe(true)
    expect(week.items.find((i) => i.id === 'gitm_z_2')!.isPassing).toBe(false)
  })

  it('groups an item by its due date, not the date it was graded', () => {
    // `gradedAt` happens to fall in the same calendar week as `dueAt` for
    // every grade in the fixtures, and for both hand-built weeks above too —
    // so nothing else in this file would notice a week grouped from the
    // wrong field. Assignment 1 is due 20 April (week 3); regraded here on
    // 1 June (week 9), it must still show up under week 3.
    const regraded = mine(grades).map((g) =>
      g.gradeItemId === 'gitm_psy101_assignment_1'
        ? { ...g, gradedAt: '2026-06-01T09:00:00.000Z' }
        : g,
    )
    const weeks = groupItemsIntoWeeks(
      psy(gradeItems),
      psy(gradeCategories),
      regraded,
      scheme,
      TERM_START,
      'UTC',
    )
    expect(weeks.map((w) => w.weekNumber)).toEqual([3, 4, 5, 6, 11])
    expect(weeks.find((w) => w.weekNumber === 3)!.items.map((i) => i.id)).toContain(
      'gitm_psy101_assignment_1',
    )
  })

  it('fails a week that falls under the scheme’s passing floor', () => {
    const failing = mine(grades).map((g) =>
      g.gradeItemId === 'gitm_psy101_assignment_1' ? { ...g, points: 4 } : g,
    )
    const weeks = groupItemsIntoWeeks(
      psy(gradeItems),
      psy(gradeCategories),
      failing,
      scheme,
      TERM_START,
      'UTC',
    )
    const week3 = weeks.find((w) => w.weekNumber === 3)!
    expect(week3.percent).toBe(10)
    expect(week3.isPassing).toBe(false)
  })

  it('orders weeks by number, whatever order the items arrive in', () => {
    const reversed = [...psy(gradeItems)].reverse()
    const weeks = groupItemsIntoWeeks(
      reversed,
      psy(gradeCategories),
      mine(grades),
      scheme,
      TERM_START,
      'UTC',
    )
    expect(weeks.map((w) => w.weekNumber)).toEqual([3, 4, 5, 6, 11])
  })

  it('drops an item whose category is not in the list it was given', () => {
    // A category filtered out by course must take its items with it, or one
    // course's gradebook grows another course's rows.
    const weeks = groupItemsIntoWeeks(psy(gradeItems), [], mine(grades), scheme, TERM_START, 'UTC')
    expect(weeks).toEqual([])
  })

  it('scores week 4 from Donna’s own quiz mark, not a mark that happens to share the same item id', () => {
    // usr_carl holds a mark on this same item, gitm_psy101_quiz_1, in the
    // unfiltered fixture `grades` array — 14/20 against Donna's own 18/20.
    // `groupItemsIntoWeeks` keys grades by gradeItemId in a Map, so a
    // helper that forgot to scope `grades` to Donna would let his row
    // silently win and this week would read 70%, not 90%.
    const week4 = psyWeeks().find((w) => w.weekNumber === 4)!
    expect(week4.items.map((i) => i.id)).toEqual(['gitm_psy101_quiz_1'])
    expect(week4.items[0]!.points).toBe(18)
    expect(week4.percent).toBe(90)
  })
})
