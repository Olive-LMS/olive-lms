'use server'

import type { FormState } from '@/lib/form-state'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { answer, field } from '@/server/form'
import * as termOperations from '@/server/operations/terms'

const read = (form: FormData) => ({
  name: field(form, 'name'),
  startsOn: field(form, 'startsOn'),
  endsOn: field(form, 'endsOn'),
})

export async function addTerm(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  return answer(
    await termOperations.addTerm(user, read(form), requestNow()),
    ({ name }) => `Added ${name}.`,
  )
}

export async function updateTerm(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = { termId: field(form, 'termId'), ...read(form) }
  return answer(await termOperations.updateTerm(user, input, requestNow()), () => 'Term saved.')
}
