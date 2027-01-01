// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import { stopJobsOnSignal } from './shutdown'

const exit = process.exit
afterEach(() => {
  process.exit = exit
})

it('takes no more jobs at the signal, and ends the process only once they are finished', async () => {
  const ended = vi.fn()
  process.exit = ended as unknown as typeof process.exit
  const before = process.listeners('SIGTERM')
  let finish = () => {}
  const stop = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))

  stopJobsOnSignal({ stop })
  const [onSignal] = process.listeners('SIGTERM').filter((each) => !before.includes(each))
  expect(stop).not.toHaveBeenCalled()

  onSignal!('SIGTERM')
  expect(stop).toHaveBeenCalledOnce()
  expect(process.listeners('SIGTERM')).toEqual(before)

  // As Next does, once its last response has been sent.
  process.exit(3)
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(ended).not.toHaveBeenCalled()

  finish()
  await vi.waitFor(() => expect(ended).toHaveBeenCalledExactlyOnceWith(3))
})
