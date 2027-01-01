import { z } from 'zod'
import type { MessageKey } from './operation'

/**
 * A line of text that has to say something, in at most 200 characters.
 * `tooLong` can use the limit as `{maximum}`.
 */
export const requiredText = (blank: MessageKey, tooLong: MessageKey) =>
  z.string().trim().min(1, blank).max(200, tooLong)
