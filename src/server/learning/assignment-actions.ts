'use server'

import { getTranslations } from 'next-intl/server'
import type { FormState } from '@/lib/form-state'
import { formatDeadline } from '@/lib/format'
import { parseRichText } from '@/lib/rich-text'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { answer, field } from '@/server/form'
import * as handInOperations from '@/server/operations/hand-in'

/** Hands in everything on the form as one new attempt, or nothing. */
export async function handIn(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser()
  const t = await getTranslations('assignment')
  const input = {
    itemId: field(form, 'itemId'),
    attempt: Number(field(form, 'attempt')),
    body: parseRichText(field(form, 'body')),
    link: field(form, 'link') || null,
    fileIds: form.getAll('fileId').map(String),
  }
  return answer(await handInOperations.handIn(user, input, requestNow()), ({ submittedAt }) =>
    t('handIn.done', { date: formatDeadline(submittedAt) }),
  )
}
