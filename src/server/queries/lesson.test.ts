import { describe, expect, it } from 'vitest'
import { REFERENCE_NOW } from '@/fixtures/now'
import { CURRENT_USER_ID } from '@/fixtures/users'
import { formatClock } from '@/lib/format'
import { getLesson } from './lesson'

describe('getLesson', () => {
  it('returns null when the lesson belongs to a different unit', async () => {
    const view = await getLesson(
      CURRENT_USER_ID, 'crs_psy101', 'unit_psy101_5', 'lsn_psy101_6_2', REFERENCE_NOW,
    )
    expect(view).toBeNull()
  })

  it('returns null when the unit belongs to a different course', async () => {
    const view = await getLesson(
      CURRENT_USER_ID, 'crs_soc101', 'unit_psy101_6', 'lsn_psy101_6_2', REFERENCE_NOW,
    )
    expect(view).toBeNull()
  })

  it('returns null for an unknown course id', async () => {
    const view = await getLesson(
      CURRENT_USER_ID, 'crs_does_not_exist', 'unit_psy101_6', 'lsn_psy101_6_2', REFERENCE_NOW,
    )
    expect(view).toBeNull()
  })

  it('returns null for an unknown lesson id', async () => {
    const view = await getLesson(
      CURRENT_USER_ID, 'crs_psy101', 'unit_psy101_6', 'lsn_does_not_exist', REFERENCE_NOW,
    )
    expect(view).toBeNull()
  })

  it('returns null for a lesson inside a still-locked unit', async () => {
    // unit_psy101_8 releases after unit_psy101_7, which parity.test.ts pins
    // as 'available' (not complete) at REFERENCE_NOW — so unit 8 is locked,
    // and a hand-edited URL naming a real lesson inside it must not resolve.
    const view = await getLesson(
      CURRENT_USER_ID, 'crs_psy101', 'unit_psy101_8', 'lsn_psy101_8_1', REFERENCE_NOW,
    )
    expect(view).toBeNull()
  })

  it('builds one stepper step per lesson in the unit', async () => {
    const view = await getLesson(
      CURRENT_USER_ID, 'crs_psy101', 'unit_psy101_6', 'lsn_psy101_6_2', REFERENCE_NOW,
    )
    expect(view!.steps.map((s) => [s.kind, s.status])).toEqual([
      ['reading', 'complete'], ['practice', 'current'], ['quiz', 'upcoming'],
    ])
  })

  it('reports the unit’s remaining time, not the lesson’s', async () => {
    const view = await getLesson(
      CURRENT_USER_ID, 'crs_psy101', 'unit_psy101_6', 'lsn_psy101_6_2', REFERENCE_NOW,
    )
    expect(view!.remainingSeconds).toBe(5382) // (4680 − 1638) + 2340
    expect(view!.durationSeconds).toBe(4680)
    expect(view!.positionSeconds).toBe(1638)
  })

  it('is not complete for a lesson that is only partway watched', async () => {
    const view = await getLesson(
      CURRENT_USER_ID, 'crs_psy101', 'unit_psy101_6', 'lsn_psy101_6_2', REFERENCE_NOW,
    )
    expect(view!.completed).toBe(false)
  })

  it('orders the transcript by atSeconds and labels each cue with a clock time', async () => {
    const view = await getLesson(
      CURRENT_USER_ID, 'crs_psy101', 'unit_psy101_6', 'lsn_psy101_6_2', REFERENCE_NOW,
    )
    expect(view!.transcript.map((c) => c.atSeconds)).toEqual([12, 34, 62])
    // formatClock does not zero-pad minutes below an hour (it pads only
    // seconds), so twelve seconds in reads '0:12', not '00:12' — asserted
    // here against the real helper rather than a hand-typed literal so this
    // test cannot drift from what formatClock actually produces.
    expect(view!.transcript[0]!.timeLabel).toBe(formatClock(12))
    expect(view!.transcript[0]!.timeLabel).toBe('0:12')
  })

  it('orders notes by atSeconds', async () => {
    const view = await getLesson(
      CURRENT_USER_ID, 'crs_psy101', 'unit_psy101_6', 'lsn_psy101_6_2', REFERENCE_NOW,
    )
    expect(view!.notes.map((n) => n.atSeconds)).toEqual([1, 75, 95, 127, 165, 195])
  })

  it('carries course and unit context alongside the lesson', async () => {
    const view = await getLesson(
      CURRENT_USER_ID, 'crs_psy101', 'unit_psy101_6', 'lsn_psy101_6_2', REFERENCE_NOW,
    )
    expect(view!.courseCode).toBe('PSY101')
    expect(view!.unitTitle).toBe('Early intervention in Psychotherapy')
    expect(view!.courseHref).toBe('/courses/crs_psy101')
  })

  it('returns view models, not fixture rows', async () => {
    const view = await getLesson(
      CURRENT_USER_ID, 'crs_psy101', 'unit_psy101_6', 'lsn_psy101_6_2', REFERENCE_NOW,
    )
    expect(view).not.toHaveProperty('required')
    expect(view!.steps[0]).not.toHaveProperty('durationSeconds')
  })
})
