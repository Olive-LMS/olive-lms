import { renderToReactElement } from '@tiptap/static-renderer/pm/react'
import type { RichText } from '@/fixtures/types'
import { RICH_TEXT } from '@/lib/rich-text'

/** Formatted text as a student reads it, built as elements and never as HTML. */
export function RichTextView({ doc }: { doc: RichText }) {
  return (
    <div className="rich-text">{renderToReactElement({ extensions: RICH_TEXT, content: doc })}</div>
  )
}
