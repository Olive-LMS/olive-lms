'use server'

import type { FormState } from '@/lib/form-state'
import { parseRichText } from '@/lib/rich-text'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import * as assignmentOperations from '@/server/operations/assignment-settings'
import { answer, field } from '../form'

export async function saveAssignment(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const attempts = field(form, 'attempts')
  const input = {
    courseId: field(form, 'courseId'),
    itemId: field(form, 'itemId'),
    accepts: {
      text: form.has('acceptsText'),
      link: form.has('acceptsLink'),
      files: form.has('acceptsFiles'),
    },
    late: { policy: field(form, 'late'), until: field(form, 'lateUntil') || null },
    // Empty for no limit. Digits only, because `Number` reads more than people mean.
    maxAttempts: attempts === '' ? null : /^[1-9]\d*$/.test(attempts) ? Number(attempts) : NaN,
    instructions: parseRichText(field(form, 'instructions')),
  }
  return answer(
    await assignmentOperations.saveAssignment(user, input, requestNow()),
    () => 'Saved. Students can see this now.',
  )
}

export async function stopCollecting(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const input = { courseId: field(form, 'courseId'), itemId: field(form, 'itemId') }
  return answer(
    await assignmentOperations.stopCollecting(user, input, requestNow()),
    () => 'Students no longer hand this in.',
  )
}
