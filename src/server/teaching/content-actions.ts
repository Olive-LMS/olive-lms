'use server'

import { eq } from 'drizzle-orm'
import { z } from 'zod'
import type { Database } from '@/db/client'
import { lessonProgress, lessons, notes, units } from '@/db/schema'
import type { FormState } from '@/lib/form-state'
import { parseLength } from '@/lib/length'
import { requireTaughtCourse } from './access'
import { day, field, refuse, requiredText, saved } from '../form'
import { editOutline, GONE, lessonIn, lessonsOf, moved, number, unitsOf } from './outline'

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
