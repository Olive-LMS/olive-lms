'use server'

import type { FormState } from '@/lib/form-state'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import * as rosterOperations from '@/server/operations/roster'
import { answer, field } from '../form'

/** Enrolls everyone whose address was typed, and says what came of the rest. */
export async function enrollPeople(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = {
    courseId: field(form, 'courseId'),
    role: field(form, 'role'),
    emails: field(form, 'emails').split(/[\s,;]+/),
  }
  return answer(
    await rosterOperations.enrollPeople(user, input, requestNow()),
    ({ enrolled, already, unknown }) =>
      [
        `Enrolled ${enrolled.length} ${enrolled.length === 1 ? 'person' : 'people'}.`,
        already.length > 0 && `${already.length} already in this course.`,
        unknown.length > 0 && `No account for ${unknown.join(', ')}.`,
      ]
        .filter(Boolean)
        .join(' '),
  )
}

export async function removePerson(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = { courseId: field(form, 'courseId'), userId: field(form, 'userId') }
  return answer(
    await rosterOperations.removePerson(user, input, requestNow()),
    () => 'Removed from the course.',
  )
}
