import { beforeAll, describe, expect, it, vi } from 'vitest'
import { REFERENCE_NOW } from '@/fixtures/now'
import { CURRENT_USER_ID } from '@/fixtures/users'
import { formatCueTime } from '@/lib/format'
import { getLesson } from './lesson'
import { loadDemoDatabase } from '@/test/db'

vi.mock('@/db/client', () => import('@/test/db'))
beforeAll(loadDemoDatabase)

describe('getLesson', () => {
  it('returns null when the lesson belongs to a different unit', async () => {
    const view = await getLesson(
      CURRENT_USER_ID,
      'crs_psy101',
      'unit_psy101_5',
      'lsn_psy101_6_2',
      REFERENCE_NOW,
    )
    expect(view).toBeNull()
  })

  it('returns null when the unit belongs to a different course', async () => {
    const view = await getLesson(
      CURRENT_USER_ID,
      'crs_soc101',
      'unit_psy101_6',
      'lsn_psy101_6_2',
      REFERENCE_NOW,
    )
    expect(view).toBeNull()
  })

  it('returns null for an unknown course id', async () => {
    const view = await getLesson(
      CURRENT_USER_ID,
      'crs_does_not_exist',
      'unit_psy101_6',
      'lsn_psy101_6_2',
      REFERENCE_NOW,
    )
    expect(view).toBeNull()
  })

  it('returns null for an unknown lesson id', async () => {
    const view = await getLesson(
      CURRENT_USER_ID,
      'crs_psy101',
      'unit_psy101_6',
      'lsn_does_not_exist',
      REFERENCE_NOW,
    )
    expect(view).toBeNull()
  })

  it('returns null for a learner with no enrollment in the course', async () => {
    // usr_anisha exists in src/fixtures/users.ts but has no row in
    // `enrollments` for any course, which is the only reason this gate can
    // be observed at all — every id below is real and coherent, and the
    // unit is released. Without the enrollment gate this returns a full
    // LessonView, including every lesson title in the unit by way of the
    // stepper, for a learner the course screen one level up already
    // refuses.
    const view = await getLesson(
      'usr_anisha',
      'crs_psy101',
      'unit_psy101_6',
      'lsn_psy101_6_2',
      REFERENCE_NOW,
    )
    expect(view).toBeNull()
  })

  it('returns null for a lesson inside a still-locked unit', async () => {
    // unit_psy101_8 releases after unit_psy101_7, which parity.test.ts pins
    // as 'available' (not complete) at REFERENCE_NOW — so unit 8 is locked,
    // and a hand-edited URL naming a real lesson inside it must not resolve.
    const view = await getLesson(
      CURRENT_USER_ID,
      'crs_psy101',
      'unit_psy101_8',
      'lsn_psy101_8_1',
      REFERENCE_NOW,
    )
    expect(view).toBeNull()
  })

  it('builds one stepper step per lesson in the unit', async () => {
    const view = await getLesson(
      CURRENT_USER_ID,
      'crs_psy101',
      'unit_psy101_6',
      'lsn_psy101_6_2',
      REFERENCE_NOW,
    )
    expect(view!.steps.map((s) => [s.kind, s.status])).toEqual([
      ['reading', 'complete'],
      ['practice', 'current'],
      ['quiz', 'upcoming'],
    ])
  })

  it('reports the unit’s remaining time, not the lesson’s', async () => {
    const view = await getLesson(
      CURRENT_USER_ID,
      'crs_psy101',
      'unit_psy101_6',
      'lsn_psy101_6_2',
      REFERENCE_NOW,
    )
    expect(view!.remainingSeconds).toBe(5382) // (4680 − 1638) + 2340
    expect(view!.durationSeconds).toBe(4680)
    expect(view!.positionSeconds).toBe(1638)
  })

  it('is not complete for a lesson that is only partway watched', async () => {
    const view = await getLesson(
      CURRENT_USER_ID,
      'crs_psy101',
      'unit_psy101_6',
      'lsn_psy101_6_2',
      REFERENCE_NOW,
    )
    expect(view!.completed).toBe(false)
  })

  it('orders the transcript by atSeconds and labels each cue with a zero-padded timestamp', async () => {
    const view = await getLesson(
      CURRENT_USER_ID,
      'crs_psy101',
      'unit_psy101_6',
      'lsn_psy101_6_2',
      REFERENCE_NOW,
    )
    expect(view!.transcript.map((c) => c.atSeconds)).toEqual([12, 34, 62])
    // `formatCueTime` zero-pads minutes below an hour, unlike `formatClock` —
    // twelve seconds in reads '00:12'. Asserted against the real helper
    // rather than a hand-typed literal so this test cannot drift from what
    // formatCueTime actually produces, and also pinned to the literal so a
    // change to the helper's own behaviour still shows up here.
    expect(view!.transcript[0]!.timeLabel).toBe(formatCueTime(12))
    expect(view!.transcript[0]!.timeLabel).toBe('00:12')
  })

  it('orders notes by atSeconds and labels each with a zero-padded timestamp', async () => {
    const view = await getLesson(
      CURRENT_USER_ID,
      'crs_psy101',
      'unit_psy101_6',
      'lsn_psy101_6_2',
      REFERENCE_NOW,
    )
    expect(view!.notes.map((n) => n.atSeconds)).toEqual([1, 75, 95, 127, 165, 195])
    expect(view!.notes[0]!.timeLabel).toBe('00:01')
    expect(view!.notes[1]!.timeLabel).toBe('01:15')
  })

  it("does not show another learner's note on the same lesson", async () => {
    // note_carl_1 sits on this exact lesson at 42 seconds — a timestamp none
    // of Donna's six uses — so a query filtering by lessonId alone surfaces
    // it here, and the ordering assertion above sees it too.
    const view = await getLesson(
      CURRENT_USER_ID,
      'crs_psy101',
      'unit_psy101_6',
      'lsn_psy101_6_2',
      REFERENCE_NOW,
    )
    expect(view!.notes.map((n) => n.id)).not.toContain('note_carl_1')
  })

  it('carries course and unit context alongside the lesson', async () => {
    const view = await getLesson(
      CURRENT_USER_ID,
      'crs_psy101',
      'unit_psy101_6',
      'lsn_psy101_6_2',
      REFERENCE_NOW,
    )
    expect(view!.courseCode).toBe('PSY101')
    expect(view!.unitTitle).toBe('Early intervention in Psychotherapy')
    expect(view!.courseHref).toBe('/courses/crs_psy101')
  })

  it('returns view models, not fixture rows', async () => {
    const view = await getLesson(
      CURRENT_USER_ID,
      'crs_psy101',
      'unit_psy101_6',
      'lsn_psy101_6_2',
      REFERENCE_NOW,
    )
    expect(view).not.toHaveProperty('required')
    expect(view!.steps[0]).not.toHaveProperty('durationSeconds')
  })

  it('carries the lesson’s own material in order, and the way on', async () => {
    const at = ['crs_psy101', 'unit_psy101_6'] as const
    const view = await getLesson(CURRENT_USER_ID, ...at, 'lsn_psy101_6_2', REFERENCE_NOW)
    expect(view!.blocks.map((b) => b.id)).toEqual(['blk_psy101_6_2_1', 'blk_psy101_6_2_2'])
    expect(view!.nextHref).toMatch(/lsn_psy101_6_3$/)
    const last = await getLesson(CURRENT_USER_ID, ...at, 'lsn_psy101_6_3', REFERENCE_NOW)
    expect(last!.nextHref).toBeNull()
  })
})
