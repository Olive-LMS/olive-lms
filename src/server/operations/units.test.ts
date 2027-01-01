// @vitest-environment node
import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { lessonProgress, lessons, notes, organizations, units, users } from '@/db/schema'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import type { Actor, MessageKey, MessageValues, Refusal, Result } from './operation'
import type { Unit } from './outline'
import { addUnit, deleteUnit, moveUnit, updateUnit, type ReleaseInput } from './units'

vi.mock('@/db/client', () => import('@/test/db'))

const NOW = '2026-05-21T23:47:13.000Z'
const PSY = 'crs_psy101' // Eight units. The last opens after the seventh.
const MAT = 'crs_mat201' // Maya does not teach this one.
const THEIRS = 'unit_mat201_1'

let maya: Actor
let tomas: Actor // An administrator, in no course.
let carl: Actor // A student in PSY.

type Added = Parameters<typeof addUnit>[1]
type Changed = Parameters<typeof updateUnit>[1]
type Moved = Parameters<typeof moveUnit>[1]
type Deleted = Parameters<typeof deleteUnit>[1]
const add = (input: Partial<Added> = {}, actor = maya) =>
  addUnit(actor, { courseId: PSY, title: 'Dreams', release: { kind: 'immediate' }, ...input }, NOW)
const change = (input: Partial<Changed> = {}, actor = maya) =>
  updateUnit(
    actor,
    {
      courseId: PSY,
      unitId: 'unit_psy101_3',
      title: 'Dreams',
      release: { kind: 'immediate' },
      ...input,
    },
    NOW,
  )
const move = (input: Partial<Moved> = {}, actor = maya) =>
  moveUnit(actor, { courseId: PSY, unitId: 'unit_psy101_3', direction: 'up', ...input }, NOW)
const drop = (input: Partial<Deleted> = {}, actor = maya) =>
  deleteUnit(actor, { courseId: PSY, unitId: 'unit_psy101_5', ...input }, NOW)

const everyUnit = () => getDb().select().from(units).orderBy(units.id)
const byId = async () => new Map((await everyUnit()).map((unit): [string, Unit] => [unit.id, unit]))
/** The last number of each of PSY's units in order, and where each is. */
const order = async () =>
  (await getDb().select().from(units).where(eq(units.courseId, PSY)).orderBy(units.ordinal)).map(
    (u) => `${u.ordinal}:${u.id.replace('unit_psy101_', '')}`,
  )
const written = <T>(result: Result<T>): T => {
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.refusal)}`)
  return result.value
}
const refuses = async (refusal: Refusal, attempt: () => Promise<Result<unknown>>) => {
  const before = await everyUnit()
  expect(await attempt()).toEqual({ ok: false, refusal })
  expect(await everyUnit()).toEqual(before)
}
const GONE: Refusal = {
  code: 'not_found',
  message: 'outline.gone',
}
const conflict = (message: MessageKey, values?: MessageValues): Refusal => ({
  code: 'conflict',
  message,
  values,
})
const after = (unitId: string): ReleaseInput => ({ kind: 'afterUnit', unitId })

beforeAll(migrateDatabase)
beforeEach(async () => {
  await emptyDatabase()
  await loadDemo(getDb())
  const people = await getDb().query.users.findMany()
  maya = people.find((p) => p.id === 'usr_maya')!
  tomas = people.find((p) => p.id === 'usr_tomas')!
  carl = people.find((p) => p.id === 'usr_carl')!
  // Out of step with how many there are, as an import can leave them.
  await getDb().update(units).set({ ordinal: 13 }).where(eq(units.id, 'unit_psy101_8'))
})

describe('adding a unit', () => {
  it('puts it last, and changes no other', async () => {
    const before = await byId()
    const unit = written(await add({ title: '  Dreams \n' }))
    expect(unit).toEqual({
      id: unit.id,
      orgId: maya.orgId,
      courseId: PSY,
      ordinal: 14,
      title: 'Dreams',
      releaseKind: 'immediate',
      releaseAfterUnitId: null,
      releaseAt: null,
      createdAt: NOW,
    })
    expect(await byId()).toEqual(before.set(unit.id, unit))
  })

  it('is open to an administrator who is in no course', async () => {
    expect(written(await add({ courseId: MAT }, tomas)).courseId).toBe(MAT)
  })
})

describe('when a unit opens', () => {
  it('is kept in the columns its kind has, and in no others', async () => {
    const rule = async (release: ReleaseInput) => {
      const { releaseKind, releaseAt, releaseAfterUnitId } = written(await change({ release }))
      return [releaseKind, releaseAt, releaseAfterUnitId]
    }
    expect(await rule({ kind: 'onDate', on: '2028-02-29' })).toEqual([
      'onDate',
      '2028-02-29T00:00:00.000Z',
      null,
    ])
    expect(await rule(after('unit_psy101_7'))).toEqual(['afterUnit', null, 'unit_psy101_7'])
    expect(await rule({ kind: 'immediate' })).toEqual(['immediate', null, null])
  })

  it.each<[string, ReleaseInput, MessageKey]>([
    ['no date', { kind: 'onDate', on: '' }, 'outline.unit.releaseDate'],
    ['a date there is not', { kind: 'onDate', on: '2027-02-29' }, 'outline.unit.releaseDate'],
    ['a rule there is not', { kind: 'never' } as unknown as ReleaseInput, 'outline.unit.release'],
  ])('is refused: %s', async (_what, release, message) => {
    await refuses({ code: 'invalid', message }, () => add({ release }))
    await refuses({ code: 'invalid', message }, () => change({ release }))
  })

  it('can wait only for a unit of the same course', async () => {
    for (const id of [THEIRS, 'unit_nowhere', '']) {
      await refuses(GONE, () => add({ release: after(id) }))
      await refuses(GONE, () => change({ release: after(id) }))
    }
  })

  it('cannot wait for itself, however far round', async () => {
    const LOOP = conflict('outline.unit.waitsForItself')
    await refuses(LOOP, () => change({ release: after('unit_psy101_3') }))
    // The eighth waits for the seventh, and now for the third through it.
    written(await change({ unitId: 'unit_psy101_7', release: after('unit_psy101_3') }))
    await refuses(LOOP, () => change({ release: after('unit_psy101_8') }))
    expect((await change({ release: after('unit_psy101_2') })).ok).toBe(true)
  })
})

describe('a unit that opens on a day', () => {
  const release = { kind: 'onDate', on: '2026-04-05' } as const
  const settle = (timeZone: string) => getDb().update(organizations).set({ timeZone })

  it('opens when that day begins where the institution is', async () => {
    await settle('Australia/Lord_Howe')
    // Ten and a half hours ahead, or eleven until the clocks go back at two that morning.
    expect(written(await add({ release })).releaseAt).toBe('2026-04-04T13:00:00.000Z')
    expect(written(await change({ release })).releaseAt).toBe('2026-04-04T13:00:00.000Z')
  })

  it('keeps its moment until the day is changed', async () => {
    // Half past two in the afternoon there, as an import can leave it.
    const releaseAt = '2026-04-05T04:00:00.000Z'
    await getDb().update(units).set({ releaseKind: 'onDate', releaseAt, releaseAfterUnitId: null })
    await settle('Australia/Lord_Howe')
    expect(written(await change({ release })).releaseAt).toBe(releaseAt)
    const moved = { ...release, on: '2026-04-06' }
    expect(written(await change({ release: moved })).releaseAt).toBe('2026-04-05T13:30:00.000Z')
  })
})

describe('a unit’s title', () => {
  it.each<[string, string, { message: MessageKey; values?: MessageValues }]>([
    ['nothing but space', ' \t', { message: 'outline.unit.titleBlank' }],
    [
      'too much',
      'x'.repeat(201),
      { message: 'outline.unit.titleTooLong', values: { maximum: 200 } },
    ],
  ])('is refused: %s', async (_what, title, why) => {
    await refuses({ code: 'invalid', ...why }, () => add({ title }))
    await refuses({ code: 'invalid', ...why }, () => change({ title }))
  })
})

describe('changing a unit', () => {
  it('changes its title and when it opens, and nothing else', async () => {
    const before = await byId()
    const release = { kind: 'onDate', on: '2026-06-02' } as const
    const unit = written(await change({ title: ' Dreams', release }))
    expect(unit).toEqual({
      ...before.get('unit_psy101_3'),
      title: 'Dreams',
      releaseKind: 'onDate',
      releaseAt: '2026-06-02T00:00:00.000Z',
    })
    expect(await byId()).toEqual(before.set(unit.id, unit))
  })
})

describe('moving a unit', () => {
  it('trades places with the one beside it, and closes any gap', async () => {
    expect(written(await move()).ordinal).toBe(2)
    expect(await order()).toEqual(['1:1', '2:3', '3:2', '4:4', '5:5', '6:6', '7:7', '8:8'])
    const unit = written(await move({ unitId: 'unit_psy101_6', direction: 'down' }))
    expect(await order()).toEqual(['1:1', '2:3', '3:2', '4:4', '5:5', '6:7', '7:6', '8:8'])
    expect(unit).toEqual((await byId()).get('unit_psy101_6'))
  })

  it('stops at either end', async () => {
    const STUCK = conflict('outline.unit.atTheEnd')
    await refuses(STUCK, () => move({ unitId: 'unit_psy101_1' }))
    await refuses(STUCK, () => move({ unitId: 'unit_psy101_8', direction: 'down' }))
  })

  it('refuses a direction there is not', () =>
    refuses({ code: 'invalid', message: 'outline.whichWay' }, () =>
      move({ direction: 'sideways' as 'up' }),
    ))
})

describe('deleting a unit', () => {
  const forget = async () => {
    await getDb().delete(lessonProgress)
    await getDb().delete(notes)
  }

  it('takes its lessons with it, closes the gap, and answers with what it was', async () => {
    await forget()
    const before = await byId()
    const kept = await getDb().$count(lessons)
    expect(written(await drop())).toEqual(before.get('unit_psy101_5'))
    expect(await order()).toEqual(['1:1', '2:2', '3:3', '4:4', '5:6', '6:7', '7:8'])
    expect(await getDb().$count(lessons)).toBe(kept - 2)
    await refuses(GONE, drop)
  })

  it('is refused while another opens after it', async () => {
    await forget()
    await refuses(conflict('outline.unit.waitedFor', { title: 'Final Exam' }), () =>
      drop({ unitId: 'unit_psy101_7' }),
    )
  })

  it('is refused while any lesson in it holds student work', async () => {
    const STAYS = conflict('outline.unit.workedOn', {
      title: 'Attachment and Early Relationships',
    })
    await getDb().delete(lessonProgress).where(eq(lessonProgress.lessonId, 'lsn_psy101_5_1'))
    await refuses(STAYS, drop)
    await forget()
    const note = { orgId: maya.orgId, userId: 'usr_carl', lessonId: 'lsn_psy101_5_2' }
    await getDb()
      .insert(notes)
      .values({ ...note, body: 'Mine', createdAt: NOW })
    await refuses(STAYS, drop)
  })
})

describe('a unit that is not in the course', () => {
  it('is not found through a course the actor teaches', async () => {
    for (const unitId of [THEIRS, 'unit_nowhere']) {
      await refuses(GONE, () => change({ unitId }))
      await refuses(GONE, () => move({ unitId }))
      await refuses(GONE, () => drop({ unitId }))
    }
  })
})

describe('a course the actor does not teach', () => {
  /** Every one answers alike, whatever else is wrong with the input. */
  const isUnknown = async (courseId: string, actor: Actor) => {
    const unitId = courseId === MAT ? THEIRS : 'unit_psy101_3'
    for (const title of ['Dreams', '']) {
      await refuses({ code: 'not_found' }, () => add({ courseId, title }, actor))
      await refuses({ code: 'not_found' }, () => change({ courseId, unitId, title }, actor))
    }
    await refuses({ code: 'not_found' }, () => move({ courseId, unitId }, actor))
    await refuses({ code: 'not_found' }, () => drop({ courseId, unitId }, actor))
  }

  it('does not exist for them, and neither does one that never did', async () => {
    await isUnknown(MAT, maya)
    await isUnknown('crs_nowhere', tomas)
    await isUnknown(PSY, carl)
  })

  it('does not exist for a learner, even one who is its instructor', async () => {
    await getDb().update(users).set({ role: 'learner' }).where(eq(users.id, 'usr_maya'))
    await isUnknown(PSY, { ...maya, role: 'learner' })
  })
})
