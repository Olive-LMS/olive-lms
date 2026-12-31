import { beforeEach, describe, expect, it, vi } from 'vitest'
import { answer } from './form'
import { ok, refused, type Refusal } from './operations/operation'

const revalidatePath = vi.hoisted(() => vi.fn())
vi.mock('next/cache', () => ({ revalidatePath }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('not found')
  },
}))

const refuse = (refusal: Refusal) => answer(refused(refusal), () => 'Saved.')

beforeEach(() => revalidatePath.mockClear())

describe('answering a form with a result', () => {
  it('announces what was done, and refreshes the pages that show it', () => {
    expect(answer(ok({ enrolled: 3 }), (made) => `Enrolled ${made.enrolled}.`)).toEqual({
      done: 'Enrolled 3.',
    })
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it.each<Refusal>([
    { code: 'invalid', message: 'Write something first.' },
    { code: 'conflict', message: 'You have used every attempt.' },
    { code: 'not_found', message: 'That note is no longer here.' },
  ])('says why nothing was saved: $code', (refusal) => {
    expect(refuse(refusal)).toEqual({ error: refusal.message })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('is the page an unknown address gets when there is nothing to say', () => {
    expect(() => refuse({ code: 'not_found' })).toThrow('not found')
  })
})
