'use server'

import type { FormState } from '@/lib/form-state'
import { parseLength } from '@/lib/length'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import * as lessonOperations from '@/server/operations/lessons'
import * as unitOperations from '@/server/operations/units'
import { answer, field } from '../form'

/**
 * The form sends one choice: `immediate`, `onDate`, or `after:` and a unit's id.
 * Any other goes on as it is, for the operation to refuse.
 */
function releaseOf(form: FormData): unitOperations.ReleaseInput {
  const choice = field(form, 'release') || 'immediate'
  return choice.startsWith('after:')
    ? { kind: 'afterUnit', unitId: choice.slice('after:'.length) }
    : ({ kind: choice, on: field(form, 'releaseOn') } as unitOperations.ReleaseInput)
}

const directionOf = (form: FormData) => (field(form, 'direction') === 'up' ? 'up' : 'down')

export async function addUnit(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = {
    courseId: field(form, 'courseId'),
    title: field(form, 'title'),
    release: releaseOf(form),
  }
  return answer(
    await unitOperations.addUnit(user, input, requestNow()),
    ({ title }) => `Added “${title}”.`,
  )
}

export async function updateUnit(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = {
    courseId: field(form, 'courseId'),
    unitId: field(form, 'unitId'),
    title: field(form, 'title'),
    release: releaseOf(form),
  }
  return answer(await unitOperations.updateUnit(user, input, requestNow()), () => 'Unit saved.')
}

export async function moveUnit(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = {
    courseId: field(form, 'courseId'),
    unitId: field(form, 'unitId'),
    direction: directionOf(form),
  } as const
  return answer(await unitOperations.moveUnit(user, input, requestNow()), () => 'Unit moved.')
}

export async function deleteUnit(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = { courseId: field(form, 'courseId'), unitId: field(form, 'unitId') }
  return answer(await unitOperations.deleteUnit(user, input, requestNow()), () => 'Unit deleted.')
}

/** What was typed about a lesson. The operation refuses a kind or length that is not one. */
const detailsOf = (form: FormData): lessonOperations.LessonDetails => ({
  title: field(form, 'title'),
  subtitle: field(form, 'subtitle'),
  kind: field(form, 'kind') as lessonOperations.LessonDetails['kind'],
  durationSeconds: parseLength(field(form, 'length')) ?? NaN,
  required: form.get('required') === 'on',
})

export async function addLesson(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = {
    courseId: field(form, 'courseId'),
    unitId: field(form, 'unitId'),
    details: detailsOf(form),
  }
  return answer(
    await lessonOperations.addLesson(user, input, requestNow()),
    ({ title }) => `Added “${title}”.`,
  )
}

export async function updateLesson(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = {
    courseId: field(form, 'courseId'),
    lessonId: field(form, 'lessonId'),
    details: detailsOf(form),
  }
  return answer(
    await lessonOperations.updateLesson(user, input, requestNow()),
    () => 'Lesson saved.',
  )
}

export async function moveLesson(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = {
    courseId: field(form, 'courseId'),
    lessonId: field(form, 'lessonId'),
    direction: directionOf(form),
  } as const
  return answer(await lessonOperations.moveLesson(user, input, requestNow()), () => 'Lesson moved.')
}

export async function deleteLesson(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = { courseId: field(form, 'courseId'), lessonId: field(form, 'lessonId') }
  return answer(
    await lessonOperations.deleteLesson(user, input, requestNow()),
    () => 'Lesson deleted.',
  )
}
