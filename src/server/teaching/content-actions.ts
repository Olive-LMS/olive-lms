'use server'

import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type Database } from '@/db/client'
import { courses, lessonProgress, lessons, notes, units } from '@/db/schema'
import type { FormState } from '@/lib/form-state'
import { parseLength } from '@/lib/length'
import { requireTaughtCourse } from './access'
import { day, field, refuse, requiredText, saved } from './form'

/**
 * Runs an edit to a course's outline while holding the course. Order is a
 * column on every sibling, so two edits at once could otherwise give two units
 * the same place, or join two release rules into a loop neither one made.
 */
function editOutline<T>(courseId: string, edit: (tx: Database) => Promise<T>): Promise<T> {
  return getDb().transaction(async (tx) => {
    await tx.select({ id: courses.id }).from(courses).where(eq(courses.id, courseId)).for('update')
    return edit(tx)
  })
}

const unitsOf = (tx: Database, courseId: string) =>
  tx
    .select()
    .from(units)
    .where(eq(units.courseId, courseId))
    .orderBy(asc(units.ordinal), asc(units.id))

const lessonsOf = (tx: Database, unitId: string) =>
  tx
    .select()
    .from(lessons)
    .where(eq(lessons.unitId, unitId))
    .orderBy(asc(lessons.ordinal), asc(lessons.id))

/** The ids in their new order with one moved a place, or null when it is already at that end. */
function moved(ids: string[], id: string, direction: string): string[] | null {
  const from = ids.indexOf(id)
  const to = direction === 'up' ? from - 1 : from + 1
  if (from < 0 || to < 0 || to >= ids.length) return null
  const next = [...ids]
  next.splice(from, 1)
  next.splice(to, 0, id)
  return next
}

/** Numbers siblings 1, 2, 3… in the order given: the numbers are shown as lesson and unit numbers. */
async function number(tx: Database, table: typeof units | typeof lessons, ids: string[]) {
  for (const [index, id] of ids.entries()) {
    await tx
      .update(table)
      .set({ ordinal: index + 1 })
      .where(eq(table.id, id))
  }
}

/** The lesson, provided it is in this course. */
async function lessonIn(tx: Database, courseId: string, lessonId: string) {
  const [row] = await tx
    .select({ lesson: lessons })
    .from(lessons)
    .innerJoin(units, eq(units.id, lessons.unitId))
    .where(and(eq(lessons.id, lessonId), eq(units.courseId, courseId)))
  return row?.lesson
}

const GONE = 'That is no longer in this course. Reload the page.'

const release = z.discriminatedUnion('releaseKind', [
  z.object({ releaseKind: z.literal('immediate') }),
  z.object({ releaseKind: z.literal('onDate'), on: day('Choose the date it opens.') }),
  z.object({ releaseKind: z.literal('afterUnit'), after: z.string().min(1) }),
])

/** The form sends one choice: `immediate`, `onDate`, or `after:` and a unit's id. */
function readRelease(form: FormData) {
  const choice = field(form, 'release')
  const parsed = release.safeParse(
    choice.startsWith('after:')
      ? { releaseKind: 'afterUnit', after: choice.slice('after:'.length) }
      : { releaseKind: choice || 'immediate', on: field(form, 'releaseOn') },
  )
  if (!parsed.success) return parsed
  const rule = parsed.data
  return {
    success: true as const,
    data: {
      releaseKind: rule.releaseKind,
      releaseAt: rule.releaseKind === 'onDate' ? `${rule.on}T00:00:00.000Z` : null,
      releaseAfterUnitId: rule.releaseKind === 'afterUnit' ? rule.after : null,
    },
  }
}

/**
 * Whether a unit opening after `after` would end up waiting for itself.
 * `deriveUnitStates` throws on a loop, so one would break the course for
 * everybody in it.
 */
function wouldLoop(
  siblings: readonly { id: string; releaseAfterUnitId: string | null }[],
  unitId: string,
  after: string,
): boolean {
  const waitsFor = new Map(siblings.map((u) => [u.id, u.releaseAfterUnitId]))
  for (let at: string | null | undefined = after; at; at = waitsFor.get(at)) {
    if (at === unitId) return true
  }
  return false
}

const unitTitle = requiredText('Enter a unit title.')

export async function addUnit(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const title = unitTitle.safeParse(field(form, 'title'))
  if (!title.success) return refuse(title.error)
  const rule = readRelease(form)
  if (!rule.success) return refuse(rule.error)

  return editOutline(course.id, async (tx) => {
    const siblings = await unitsOf(tx, course.id)
    const { releaseAfterUnitId: after } = rule.data
    if (after && !siblings.some((u) => u.id === after)) return refuse(GONE)
    await tx.insert(units).values({
      orgId: course.orgId,
      courseId: course.id,
      ordinal: (siblings.at(-1)?.ordinal ?? 0) + 1,
      title: title.data,
      ...rule.data,
    })
    return saved(`Added “${title.data}”.`)
  })
}

export async function updateUnit(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const title = unitTitle.safeParse(field(form, 'title'))
  if (!title.success) return refuse(title.error)
  const rule = readRelease(form)
  if (!rule.success) return refuse(rule.error)
  const unitId = field(form, 'unitId')

  return editOutline(course.id, async (tx) => {
    const siblings = await unitsOf(tx, course.id)
    const { releaseAfterUnitId: after } = rule.data
    if (!siblings.some((u) => u.id === unitId)) return refuse(GONE)
    if (after && !siblings.some((u) => u.id === after)) return refuse(GONE)
    if (after && wouldLoop(siblings, unitId, after)) {
      return refuse('That unit already waits for this one, so neither would ever open.')
    }
    await tx
      .update(units)
      .set({ title: title.data, ...rule.data })
      .where(eq(units.id, unitId))
    return saved('Unit saved.')
  })
}

export async function moveUnit(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  return editOutline(course.id, async (tx) => {
    const ids = (await unitsOf(tx, course.id)).map((u) => u.id)
    const next = moved(ids, field(form, 'unitId'), field(form, 'direction'))
    if (!next) return refuse('That unit can’t move any further.')
    await number(tx, units, next)
    return saved('Unit moved.')
  })
}

/** Refuses while the unit holds student work, which would be deleted with it. */
export async function deleteUnit(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const unitId = field(form, 'unitId')
  return editOutline(course.id, async (tx) => {
    const siblings = await unitsOf(tx, course.id)
    if (!siblings.some((u) => u.id === unitId)) return refuse(GONE)
    const waiting = siblings.find((u) => u.releaseAfterUnitId === unitId)
    if (waiting) return refuse(`“${waiting.title}” opens after this unit. Change that first.`)
    for (const lesson of await lessonsOf(tx, unitId)) {
      if (await hasStudentWork(tx, lesson.id)) {
        return refuse(
          `Students have already worked on “${lesson.title}”, so this unit has to stay.`,
        )
      }
    }
    await tx.delete(units).where(eq(units.id, unitId))
    await number(
      tx,
      units,
      siblings.filter((u) => u.id !== unitId).map((u) => u.id),
    )
    return saved('Unit deleted.')
  })
}

async function hasStudentWork(tx: Database, lessonId: string): Promise<boolean> {
  const started = await tx.$count(lessonProgress, eq(lessonProgress.lessonId, lessonId))
  return started > 0 || (await tx.$count(notes, eq(notes.lessonId, lessonId))) > 0
}

const lessonDetails = z.object({
  title: requiredText('Enter a lesson title.'),
  subtitle: z.string().max(200),
  kind: z.enum(['video', 'reading', 'practice', 'quiz'], 'Choose what kind of lesson it is.'),
  durationSeconds: z.number('Enter the length in minutes, like 12, or as 12:30.').max(24 * 60 * 60),
  required: z.boolean(),
})

const readLesson = (form: FormData) =>
  lessonDetails.safeParse({
    title: field(form, 'title'),
    subtitle: field(form, 'subtitle'),
    kind: field(form, 'kind'),
    durationSeconds: parseLength(field(form, 'length')),
    required: form.get('required') === 'on',
  })

export async function addLesson(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const parsed = readLesson(form)
  if (!parsed.success) return refuse(parsed.error)
  const unitId = field(form, 'unitId')

  return editOutline(course.id, async (tx) => {
    if (!(await unitsOf(tx, course.id)).some((u) => u.id === unitId)) return refuse(GONE)
    const siblings = await lessonsOf(tx, unitId)
    await tx.insert(lessons).values({
      orgId: course.orgId,
      unitId,
      ordinal: (siblings.at(-1)?.ordinal ?? 0) + 1,
      ...parsed.data,
    })
    return saved(`Added “${parsed.data.title}”.`)
  })
}

export async function updateLesson(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  const parsed = readLesson(form)
  if (!parsed.success) return refuse(parsed.error)

  return editOutline(course.id, async (tx) => {
    const lesson = await lessonIn(tx, course.id, field(form, 'lessonId'))
    if (!lesson) return refuse(GONE)
    await tx.update(lessons).set(parsed.data).where(eq(lessons.id, lesson.id))
    return saved('Lesson saved.')
  })
}

export async function moveLesson(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  return editOutline(course.id, async (tx) => {
    const lesson = await lessonIn(tx, course.id, field(form, 'lessonId'))
    if (!lesson) return refuse(GONE)
    const ids = (await lessonsOf(tx, lesson.unitId)).map((l) => l.id)
    const next = moved(ids, lesson.id, field(form, 'direction'))
    if (!next) return refuse('That lesson can’t move any further.')
    await number(tx, lessons, next)
    return saved('Lesson moved.')
  })
}

/** Refuses once a student has progress or notes in the lesson, which would be deleted with it. */
export async function deleteLesson(_previous: FormState, form: FormData): Promise<FormState> {
  const { course } = await requireTaughtCourse(form.get('courseId'))
  return editOutline(course.id, async (tx) => {
    const lesson = await lessonIn(tx, course.id, field(form, 'lessonId'))
    if (!lesson) return refuse(GONE)
    if (await hasStudentWork(tx, lesson.id)) {
      return refuse('Students have already worked on this lesson, so it has to stay.')
    }
    await tx.delete(lessons).where(eq(lessons.id, lesson.id))
    await number(
      tx,
      lessons,
      (await lessonsOf(tx, lesson.unitId)).map((l) => l.id),
    )
    return saved('Lesson deleted.')
  })
}
