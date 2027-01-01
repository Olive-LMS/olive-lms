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
  it('announces what was done, and refreshes the pages that show it', async () => {
    expect(await answer(ok({ enrolled: 3 }), (made) => `Enrolled ${made.enrolled}.`)).toEqual({
      done: 'Enrolled 3.',
    })
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it.each<[Refusal, string]>([
    [
      { code: 'invalid', message: 'lesson.notes.tooLong', values: { maximum: 5000 } },
      'Keep a note under 5,000 characters.',
    ],
    [{ code: 'conflict', message: 'assignment.closed.attempts' }, 'You have used every attempt.'],
    [
      { code: 'not_found', message: 'lesson.notes.gone' },
      'That note is no longer here. Reload the page.',
    ],
  ])('says why nothing was saved: $0.code', async (refusal, error) => {
    expect(await refuse(refusal)).toEqual({ error })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('is the page an unknown address gets when there is nothing to say', async () => {
    await expect(refuse({ code: 'not_found' })).rejects.toThrow('not found')
  })
})
