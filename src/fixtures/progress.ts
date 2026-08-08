import { lessons, units } from './content'
import { REFERENCE_NOW } from './now'
import { CURRENT_USER_ID } from './users'
import type { LessonProgress, Note } from './types'

/**
 * How many of each unit's lessons — taken in ordinal order — Donna has
 * finished. Held as a fact-per-unit rather than a hand-listed set of lesson
 * ids so the completion counts stay honest against `content.ts`: change a
 * unit's lesson count there and this map still produces a valid prefix.
 */
const COMPLETED_PER_UNIT: Readonly<Record<string, number>> = {
  unit_psy101_1: 3,
  unit_psy101_2: 3,
  unit_psy101_3: 3,
  unit_psy101_4: 2,
  unit_psy101_5: 2,
  unit_psy101_6: 1,
  unit_psy101_7: 0,
  unit_psy101_8: 0,
  unit_soc101_1: 3,
  unit_soc101_2: 3,
  unit_soc101_3: 3,
  unit_soc101_4: 0,
  unit_mat201_1: 5,
  unit_mat201_2: 2,
  unit_mat201_3: 0,
  unit_phy101_1: 3,
  unit_phy101_2: 0,
  unit_phi102_1: 0,
  unit_pol101_1: 0,
}

const DAY_MS = 24 * 60 * 60 * 1000
const TERM_START_MS = new Date('2026-04-06T15:00:00.000Z').getTime()
// Derived from REFERENCE_NOW rather than a second frozen literal: this fixture set is authored around one instant, and a cap that drifted from it would be a second clock.
const COMPLETION_CUTOFF_MS = new Date(REFERENCE_NOW).getTime() - 3 * DAY_MS

/** A unit's material lands roughly a week after the one before it, never later than a few days before the reference instant. */
function completedAtFor(unitOrdinal: number): string {
  const at = TERM_START_MS + (unitOrdinal - 1) * 7 * DAY_MS
  return new Date(Math.min(at, COMPLETION_CUTOFF_MS)).toISOString()
}

const completedRows: LessonProgress[] = units.flatMap((unit) => {
  const completedCount = COMPLETED_PER_UNIT[unit.id] ?? 0
  const unitLessons = lessons
    .filter((lesson) => lesson.unitId === unit.id)
    .slice()
    .sort((a, b) => a.ordinal - b.ordinal)
    .slice(0, completedCount)

  return unitLessons.map((lesson) => ({
    id: `prg_donna_${lesson.id}`,
    userId: CURRENT_USER_ID,
    lessonId: lesson.id,
    positionSeconds: lesson.durationSeconds,
    completedAt: completedAtFor(unit.ordinal),
  }))
})

export const lessonProgress: readonly LessonProgress[] = [
  ...completedRows,
  // The lesson on screen: partway through, not yet finished.
  {
    id: 'prg_donna_lsn_psy101_6_2',
    userId: CURRENT_USER_ID,
    lessonId: 'lsn_psy101_6_2',
    positionSeconds: 1638,
    completedAt: null,
  },
]

/** Donna's notes on the lesson currently on screen, at the prototype's six timestamps. */
export const notes: readonly Note[] = [
  {
    id: 'note_donna_1',
    userId: CURRENT_USER_ID,
    lessonId: 'lsn_psy101_6_2',
    atSeconds: 1,
    body: 'Jung started out as the heir apparent to Freud — worth remembering before the split.',
    createdAt: '2026-05-19T19:02:00.000Z',
  },
  {
    id: 'note_donna_2',
    userId: CURRENT_USER_ID,
    lessonId: 'lsn_psy101_6_2',
    atSeconds: 75,
    body: 'Collective unconscious vs. personal unconscious — this is the actual break with Freud, not just a personality clash.',
    createdAt: '2026-05-19T19:03:00.000Z',
  },
  {
    id: 'note_donna_3',
    userId: CURRENT_USER_ID,
    lessonId: 'lsn_psy101_6_2',
    atSeconds: 95,
    body: 'Archetypes are inherited, not learned — that is the part I keep wanting to argue with.',
    createdAt: '2026-05-19T19:04:00.000Z',
  },
  {
    id: 'note_donna_4',
    userId: CURRENT_USER_ID,
    lessonId: 'lsn_psy101_6_2',
    atSeconds: 127,
    body: 'Good exam question: give one example of an archetype showing up across unrelated cultures.',
    createdAt: '2026-05-19T19:05:00.000Z',
  },
  {
    id: 'note_donna_5',
    userId: CURRENT_USER_ID,
    lessonId: 'lsn_psy101_6_2',
    atSeconds: 165,
    body: 'Re-watch this bit before the quiz — the distinction between symbol and sign is easy to blur.',
    createdAt: '2026-05-19T19:06:00.000Z',
  },
  {
    id: 'note_donna_6',
    userId: CURRENT_USER_ID,
    lessonId: 'lsn_psy101_6_2',
    atSeconds: 195,
    body: 'Compare this to Freud on dream interpretation for the unit 6 essay.',
    createdAt: '2026-05-19T19:07:00.000Z',
  },
]
