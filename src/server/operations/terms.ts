import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { terms } from '@/db/schema'
import { day } from '@/lib/day'
import { invalid, ok, refused, type Actor, type MessageKey, type Result } from './operation'
import { requiredText } from './text'

export type Term = typeof terms.$inferSelect

const details = {
  name: requiredText('terms.name', 'terms.nameTooLong'),
  startsOn: day('terms.startsOn' satisfies MessageKey),
  endsOn: day('terms.endsOn' satisfies MessageKey),
}
const inOrder = (term: { startsOn: string; endsOn: string }) => term.endsOn >= term.startsOn
const BACKWARDS = 'terms.backwards' satisfies MessageKey

const newTerm = z.object(details).refine(inOrder, BACKWARDS)

/** Adds a term to the actor's institution, which only an administrator may. */
export async function addTerm(
  actor: Actor,
  input: z.input<typeof newTerm>,
  now: string,
): Promise<Result<Term>> {
  if (actor.role !== 'admin') return refused({ code: 'not_found' })
  const parsed = newTerm.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const [term] = await getDb()
    .insert(terms)
    .values({ orgId: actor.orgId, ...parsed.data, createdAt: now })
    .returning()
  return ok(term!)
}

const changedTerm = z.object({ termId: z.string(), ...details }).refine(inOrder, BACKWARDS)

/** Changes the name and days of one of the institution's terms. */
export async function updateTerm(
  actor: Actor,
  input: z.input<typeof changedTerm>,
  _now: string,
): Promise<Result<Term>> {
  if (actor.role !== 'admin') return refused({ code: 'not_found' })
  const parsed = changedTerm.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { termId, ...values } = parsed.data
  const [term] = await getDb()
    .update(terms)
    .set(values)
    .where(and(eq(terms.id, termId), eq(terms.orgId, actor.orgId)))
    .returning()
  if (term) return ok(term)
  return refused({ code: 'not_found', message: 'terms.gone' satisfies MessageKey })
}
