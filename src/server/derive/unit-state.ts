import type { Lesson, LessonProgress, Unit } from '@/fixtures/types'

export type UnitState = 'done' | 'current' | 'available' | 'locked'

/**
 * The state of every unit in one course.
 *
 * Resolved for the whole course rather than one unit at a time: an `afterUnit`
 * release rule has to know whether the unit it names is complete, and that is
 * itself derived. Taking it as a parameter would let the caller and this
 * function disagree about the same fact.
 */
export function deriveUnitStates(
  units: readonly Unit[],
  lessons: readonly Lesson[],
  progress: readonly LessonProgress[],
  now: string,
): Record<string, UnitState> {
  const lessonsByUnit = new Map<string, Lesson[]>()
  for (const l of lessons) {
    const list = lessonsByUnit.get(l.unitId)
    if (list) list.push(l)
    else lessonsByUnit.set(l.unitId, [l])
  }

  const progressByLesson = new Map(progress.map((p) => [p.lessonId, p]))
  const unitById = new Map(units.map((u) => [u.id, u]))
  const nowMs = Date.parse(now)

  const requiredIn = (unitId: string) => (lessonsByUnit.get(unitId) ?? []).filter((l) => l.required)
  const isDone = (lessonId: string) => progressByLesson.get(lessonId)?.completedAt != null

  /**
   * Vacuously true for a unit with no required lessons — otherwise an empty
   * unit would deadlock every unit released behind it.
   */
  const isComplete = (unitId: string) => requiredIn(unitId).every((l) => isDone(l.id))

  const resolving = new Set<string>()
  const isReleased = (unit: Unit): boolean => {
    switch (unit.release.kind) {
      case 'immediate':
        return true
      case 'onDate':
        return nowMs >= Date.parse(unit.release.at)
      case 'afterUnit': {
        const target = unitById.get(unit.release.unitId)
        if (!target) {
          throw new Error(
            `${unit.id} releases after ${unit.release.unitId}, which is not among these units`,
          )
        }
        if (resolving.has(unit.id)) {
          throw new Error(`${unit.id} is part of a release cycle`)
        }
        resolving.add(unit.id)
        try {
          return isReleased(target) && isComplete(target.id)
        } finally {
          resolving.delete(unit.id)
        }
      }
    }
  }

  const states: Record<string, UnitState> = {}
  for (const unit of units) {
    if (!isReleased(unit)) {
      states[unit.id] = 'locked'
      continue
    }
    if (isComplete(unit.id)) {
      states[unit.id] = 'done'
      continue
    }
    const started = (lessonsByUnit.get(unit.id) ?? []).some((l) => {
      const p = progressByLesson.get(l.id)
      return p != null && (p.positionSeconds > 0 || p.completedAt != null)
    })
    states[unit.id] = started ? 'current' : 'available'
  }
  return states
}
