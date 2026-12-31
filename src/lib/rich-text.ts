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

/**
 * Reads a document an editor sent, or null when it is empty or not one.
 *
 * The document comes from a browser, so it is rebuilt from the schema and not
 * trusted: a node or mark the schema does not have is refused, and a link has
 * to lead to a web page or an email address.
 */
export function parseRichText(json: string): RichText | null {
  if (json.length > MAX_LENGTH) return null
  try {
    const doc = getSchema(RICH_TEXT).nodeFromJSON(JSON.parse(json))
    doc.check()
    let safe = doc.type.name === 'doc' && doc.textContent.trim() !== ''
    doc.descendants((node) => {
      for (const mark of node.marks) {
        if (mark.type.name === 'link' && !SAFE_LINK.test(String(mark.attrs.href))) safe = false
      }
    })
    return safe ? (doc.toJSON() as RichText) : null
  } catch {
    return null
  }
}
