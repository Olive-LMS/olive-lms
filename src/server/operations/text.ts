import { z } from 'zod'
import type { RichText } from '@/fixtures/types'
import { readRichText, type RichTextProblem } from '@/lib/rich-text'
import type { MessageKey } from './operation'

/**
 * A line of text that has to say something, in at most 200 characters.
 * `tooLong` can use the limit as `{maximum}`.
 */
export const requiredText = (blank: MessageKey, tooLong: MessageKey) =>
  z.string().trim().min(1, blank).max(200, tooLong)

/**
 * Formatted text, as a document or as the JSON an editor sends for one. Null
 * when there is none, or no words in it. `unreadable` has a message for each
 * reason it cannot be read.
 */
export const richText = (unreadable: Readonly<Record<RichTextProblem, MessageKey>>) =>
  z
    .custom<RichText | string>()
    .nullable()
    .transform((typed, context) => {
      if (typed === null) return null
      const read = readRichText(typed)
      if (read.ok) return read.doc
      context.addIssue(unreadable[read.problem])
      return null
    })
