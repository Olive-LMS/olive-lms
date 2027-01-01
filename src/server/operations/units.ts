import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { units } from '@/db/schema'
import { movedTo, startOf } from '@/lib/zoned-time'
import { getInstitutionSettings } from '@/server/queries/institution'
import { taughtCourse } from '@/server/queries/taught-courses'
import { invalid, ok, refused, type Actor, type MessageKey, type Result } from './operation'
import {
  direction,
  editOutline,
  GONE,
  hasStudentWork,
  lessonsOf,
  moved,
  number,
  unitsOf,
  type Unit,
} from './outline'
import { requiredText } from './text'

/** When a unit opens, read into what the three columns that hold it are written from. */
const release = z
  .discriminatedUnion(
    'kind',
    [
      z.object({ kind: z.literal('immediate') }),
      /** From the start of a day, where the institution is. */
      z.object({
        kind: z.literal('onDate'),
        on: z.iso.date('outline.unit.releaseDate' satisfies MessageKey),
      }),
      /** Once the student has finished another unit of the course. */
      z.object({ kind: z.literal('afterUnit'), unitId: z.string() }),
    ],
    'outline.unit.release' satisfies MessageKey,
  )
  .transform((rule) => ({
    releaseKind: rule.kind,
    releaseOn: rule.kind === 'onDate' ? rule.on : null,
    releaseAfterUnitId: rule.kind === 'afterUnit' ? rule.unitId : null,
  }))

export type ReleaseInput = z.input<typeof release>

/**
 * Whether a unit opening after `after` would end up waiting for itself.
 * `deriveUnitStates` throws on a loop, so one would break the course for
 * everybody in it.
 */
function wouldLoop(siblings: readonly Unit[], unitId: string, after: string): boolean {
  const waitsFor = new Map(siblings.map((u) => [u.id, u.releaseAfterUnitId]))
  for (let at: string | null | undefined = after; at; at = waitsFor.get(at)) {
    if (at === unitId) return true
  }
  return false
}

const newUnit = z.object({
  courseId: z.string(),
  title: requiredText('outline.unit.titleBlank', 'outline.unit.titleTooLong'),
  release,
})

/** Adds a unit at the end of a course the actor teaches. */
export async function addUnit(
  actor: Actor,
  input: z.input<typeof newUnit>,
  now: string,
): Promise<Result<Unit>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = newUnit.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { releaseOn, ...rule } = parsed.data.release
  const { title } = parsed.data
  const { timeZone } = await getInstitutionSettings(actor.orgId)

  return editOutline(course.id, async (tx): Promise<Result<Unit>> => {
    const siblings = await unitsOf(tx, course.id)
    const after = rule.releaseAfterUnitId
    if (after !== null && !siblings.some((u) => u.id === after)) return refused(GONE)
    const [unit] = await tx
      .insert(units)
      .values({
        orgId: course.orgId,
        courseId: course.id,
        ordinal: (siblings.at(-1)?.ordinal ?? 0) + 1,
        title,
        ...rule,
        releaseAt: releaseOn && startOf(releaseOn, timeZone),
        createdAt: now,
      })
      .returning()
    return ok(unit!)
  })
}

const changedUnit = newUnit.extend({ unitId: z.string() })

/** Changes a unit's title and when it opens, and nothing else about it. */
export async function updateUnit(
  actor: Actor,
  input: z.input<typeof changedUnit>,
  _now: string,
): Promise<Result<Unit>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = changedUnit.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { releaseOn, ...rule } = parsed.data.release
  const { unitId, title } = parsed.data
  const { timeZone } = await getInstitutionSettings(actor.orgId)

  return editOutline(course.id, async (tx): Promise<Result<Unit>> => {
    const siblings = await unitsOf(tx, course.id)
    const after = rule.releaseAfterUnitId
    const current = siblings.find((u) => u.id === unitId)
    if (!current) return refused(GONE)
    if (after !== null && !siblings.some((u) => u.id === after)) return refused(GONE)
    if (after !== null && wouldLoop(siblings, unitId, after)) {
      return refused({
        code: 'conflict',
        message: 'outline.unit.waitsForItself' satisfies MessageKey,
      })
    }
    const releaseAt = releaseOn && movedTo(releaseOn, startOf, current.releaseAt, timeZone)
    const [unit] = await tx
      .update(units)
      .set({ title, ...rule, releaseAt })
      .where(eq(units.id, unitId))
      .returning()
    return ok(unit!)
  })
}

const movedUnit = z.object({ courseId: z.string(), unitId: z.string(), direction })

/** Moves a unit one place up or down its course. */
export async function moveUnit(
  actor: Actor,
  input: z.input<typeof movedUnit>,
  _now: string,
): Promise<Result<Unit>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })
  const parsed = movedUnit.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)

  return editOutline(course.id, async (tx): Promise<Result<Unit>> => {
    const siblings = await unitsOf(tx, course.id)
    const unit = siblings.find((u) => u.id === parsed.data.unitId)
    if (!unit) return refused(GONE)
    const ids = siblings.map((u) => u.id)
    const next = moved(ids, unit.id, parsed.data.direction)
    if (!next)
      return refused({ code: 'conflict', message: 'outline.unit.atTheEnd' satisfies MessageKey })
    await number(tx, units, next)
    return ok({ ...unit, ordinal: next.indexOf(unit.id) + 1 })
  })
}

/**
 * Deletes a unit and the lessons in it, and answers with what it was. Refuses
 * while it holds student work, which would be deleted with it.
 */
export async function deleteUnit(
  actor: Actor,
  input: { courseId: string; unitId: string },
  _now: string,
): Promise<Result<Unit>> {
  const course = await taughtCourse(actor, input.courseId)
  if (!course) return refused({ code: 'not_found' })

  return editOutline(course.id, async (tx): Promise<Result<Unit>> => {
    const siblings = await unitsOf(tx, course.id)
    const unit = siblings.find((u) => u.id === input.unitId)
    if (!unit) return refused(GONE)
    const waiting = siblings.find((u) => u.releaseAfterUnitId === unit.id)
    if (waiting) {
      return refused({
        code: 'conflict',
        message: 'outline.unit.waitedFor' satisfies MessageKey,
        values: { title: waiting.title },
      })
    }
    for (const lesson of await lessonsOf(tx, unit.id)) {
      if (await hasStudentWork(tx, lesson.id)) {
        return refused({
          code: 'conflict',
          message: 'outline.unit.workedOn' satisfies MessageKey,
          values: { title: lesson.title },
        })
      }
    }
    await tx.delete(units).where(eq(units.id, unit.id))
    const left = siblings.filter((u) => u !== unit)
    await number(
      tx,
      units,
      left.map((u) => u.id),
    )
    return ok(unit)
  })
}
