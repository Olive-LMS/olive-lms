import { getSchema } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import type { RichText } from '@/fixtures/types'

/**
 * What formatted text can contain. The editor, the check on save and the page
 * a student reads all use this one list, so none of them can hold something
 * another cannot.
 *
 * Headings start at the second level, because a lesson's title is the first.
 */
export const RICH_TEXT = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    link: { openOnClick: false, defaultProtocol: 'https' },
  }),
]

const SAFE_LINK = /^(https?:\/\/|mailto:)/i

/** Roughly forty pages. */
const MAX_LENGTH = 200_000

export type RichTextProblem = 'tooLong' | 'badLink' | 'malformed'

/** The document read, which is null when there is no text, or why it cannot be read. */
export type RichTextReading =
  { ok: true; doc: RichText | null } | { ok: false; problem: RichTextProblem }

const unreadable = (problem: RichTextProblem): RichTextReading => ({ ok: false, problem })

/**
 * Reads a document, or the JSON an editor sent for one. Nothing at all, or a
 * document with no words in it, is no text.
 *
 * The document comes from a browser, so it is rebuilt from the schema and not
 * trusted: a node or mark the schema does not have is refused, and a link has
 * to lead to a web page or an email address.
 */
export function readRichText(typed: string | RichText): RichTextReading {
  // What cannot be written as JSON is not a document either.
  const json = typeof typed === 'string' ? typed : String(JSON.stringify(typed))
  if (json.length > MAX_LENGTH) return unreadable('tooLong')
  if (json.trim() === '') return { ok: true, doc: null }
  try {
    const doc = getSchema(RICH_TEXT).nodeFromJSON(JSON.parse(json))
    doc.check()
    if (doc.type.name !== 'doc') return unreadable('malformed')
    let safe = true
    doc.descendants((node) => {
      for (const mark of node.marks) {
        if (mark.type.name === 'link' && !SAFE_LINK.test(String(mark.attrs.href))) safe = false
      }
    })
    if (!safe) return unreadable('badLink')
    return { ok: true, doc: doc.textContent.trim() === '' ? null : (doc.toJSON() as RichText) }
  } catch {
    return unreadable('malformed')
  }
}
