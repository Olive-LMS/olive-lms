'use server'

import type { FormState } from '@/lib/form-state'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import * as gradeOperations from '@/server/operations/grade-setup'
import * as markOperations from '@/server/operations/marks'
import { answer, field } from '../form'

/** Typed numbers only: `Number('')` is 0, and an empty box is not a zero. */
const numeric = (typed: string) => (/^\d+(\.\d+)?$/.test(typed) ? Number(typed) : NaN)

const readCategory = (form: FormData) => ({
  courseId: field(form, 'courseId'),
  name: field(form, 'name'),
  weight: numeric(field(form, 'weight')),
})

export async function addCategory(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  return answer(
    await gradeOperations.addCategory(user, readCategory(form), requestNow()),
    ({ name }) => `Added “${name}”.`,
  )
}

export async function updateCategory(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = { categoryId: field(form, 'categoryId'), ...readCategory(form) }
  return answer(
    await gradeOperations.updateCategory(user, input, requestNow()),
    () => 'Category saved.',
  )
}

export async function deleteCategory(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = { courseId: field(form, 'courseId'), categoryId: field(form, 'categoryId') }
  return answer(
    await gradeOperations.deleteCategory(user, input, requestNow()),
    () => 'Category deleted.',
  )
}

const readItem = (form: FormData) => ({
  courseId: field(form, 'courseId'),
  name: field(form, 'name'),
  categoryId: field(form, 'categoryId'),
  pointsPossible: numeric(field(form, 'points')),
  due: field(form, 'due'),
})

export async function addItem(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  return answer(
    await gradeOperations.addItem(user, readItem(form), requestNow()),
    ({ name }) => `Added “${name}”.`,
  )
}

export async function updateItem(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = { itemId: field(form, 'itemId'), ...readItem(form) }
  return answer(await gradeOperations.updateItem(user, input, requestNow()), () => 'Item saved.')
}

export async function deleteItem(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = { courseId: field(form, 'courseId'), itemId: field(form, 'itemId') }
  return answer(await gradeOperations.deleteItem(user, input, requestNow()), () => 'Item deleted.')
}

/** Each student's row on the mark sheet: what was typed, and what it was showing before. */
function readMarks(form: FormData) {
  const students = [...form.keys()].flatMap((name) => /^mark:(.*)$/.exec(name)?.[1] ?? [])
  return Object.fromEntries(
    students.map((id) => {
      const typed = field(form, `mark:${id}`)
      const shown = field(form, `was:${id}`)
      return [
        id,
        {
          points: typed === '' ? null : numeric(typed),
          feedback: field(form, `feedback:${id}`),
          was: {
            points: shown === '' ? null : Number(shown),
            feedback: field(form, `wasFeedback:${id}`),
          },
        },
      ]
    }),
  )
}

export async function saveMarks(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = {
    courseId: field(form, 'courseId'),
    itemId: field(form, 'itemId'),
    marks: readMarks(form),
  }
  return answer(
    await markOperations.saveMarks(user, input, requestNow()),
    ({ length }) => `Saved ${length} ${length === 1 ? 'mark' : 'marks'}.`,
  )
}
