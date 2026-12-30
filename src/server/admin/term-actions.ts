'use server'

import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { terms } from '@/db/schema'
import type { FormState } from '@/lib/form-state'
import { requireRole } from '@/server/auth/current-user'
import { day, field, refuse, requiredText, saved } from '@/server/teaching/form'

const term = z
  .object({
    name: requiredText('Enter a term name.'),
    startsOn: day('Choose the first day.'),
    endsOn: day('Choose the last day.'),
  })
  .refine((t) => t.endsOn >= t.startsOn, 'The last day can’t be before the first.')

const read = (form: FormData) =>
  term.safeParse({
    name: field(form, 'name'),
    startsOn: field(form, 'startsOn'),
    endsOn: field(form, 'endsOn'),
  })

export async function addTerm(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireRole('admin')
  const parsed = read(form)
  if (!parsed.success) return refuse(parsed.error)
  await getDb()
    .insert(terms)
    .values({ orgId: user.orgId, ...parsed.data })
  return saved(`Added ${parsed.data.name}.`)
}

export async function updateTerm(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireRole('admin')
  const parsed = read(form)
  if (!parsed.success) return refuse(parsed.error)
  await getDb()
    .update(terms)
    .set(parsed.data)
    .where(and(eq(terms.id, field(form, 'termId')), eq(terms.orgId, user.orgId)))
  return saved('Term saved.')
}
