'use client'

import { useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import { Icon, type IconName } from '@/components/olive/icon'
import type { RichText } from '@/fixtures/types'
import { RICH_TEXT } from '@/lib/rich-text'
import { cn } from '@/lib/utils'

const LINK = /^(https?:\/\/|mailto:)/i

function setLink(editor: Editor) {
  const current = String(editor.getAttributes('link').href ?? '')
  const typed = window.prompt('Link address. Leave it empty to remove the link.', current)
  if (typed === null) return
  const text = typed.trim()
  const chain = editor.chain().focus().extendMarkRange('link')
  if (text === '') chain.unsetLink().run()
  else chain.setLink({ href: LINK.test(text) ? text : `https://${text}` }).run()
}

/** `is` names the mark or node a control turns on, when it turns one on. */
const CONTROLS: readonly {
  icon: IconName
  label: string
  run(editor: Editor): void
  is?: [string, object?]
}[] = [
  { icon: 'bold', label: 'Bold', is: ['bold'], run: (e) => e.chain().focus().toggleBold().run() },
  {
    icon: 'italic',
    label: 'Italic',
    is: ['italic'],
    run: (e) => e.chain().focus().toggleItalic().run(),
  },
  {
    icon: 'heading',
    label: 'Heading',
    is: ['heading', { level: 2 }],
    run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    icon: 'subheading',
    label: 'Subheading',
    is: ['heading', { level: 3 }],
    run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    icon: 'bullets',
    label: 'Bulleted list',
    is: ['bulletList'],
    run: (e) => e.chain().focus().toggleBulletList().run(),
  },
  {
    icon: 'numbers',
    label: 'Numbered list',
    is: ['orderedList'],
    run: (e) => e.chain().focus().toggleOrderedList().run(),
  },
  {
    icon: 'quote',
    label: 'Quote',
    is: ['blockquote'],
    run: (e) => e.chain().focus().toggleBlockquote().run(),
  },
  { icon: 'link', label: 'Link', is: ['link'], run: setLink },
  { icon: 'undo', label: 'Undo', run: (e) => e.chain().focus().undo().run() },
  { icon: 'redo', label: 'Redo', run: (e) => e.chain().focus().redo().run() },
]

/**
 * Formatted text in a form. What is typed looks the way a student will read
 * it, and is sent as the editor's document in a hidden field.
 */
export function RichTextField({
  label,
  name,
  defaultValue,
}: {
  label: string
  name: string
  defaultValue?: RichText
}) {
  const [value, setValue] = useState(defaultValue ? JSON.stringify(defaultValue) : '')
  const input = useRef<HTMLInputElement>(null)
  const editor = useEditor({
    extensions: RICH_TEXT,
    content: defaultValue,
    // The server has no document to build an editor in.
    immediatelyRender: false,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
        class: 'rich-text min-h-32 px-4 py-3 text-foreground',
      },
    },
    onUpdate: ({ editor: changed }) => setValue(JSON.stringify(changed.getJSON())),
  })
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      CONTROLS.map(({ is }) => (is && e ? e.isActive(is[0], is[1]) : undefined)),
  })

  // A form that adds something empties itself afterwards, which only reaches
  // real fields. What was written after it was sent stays.
  const sent = useRef<string>(undefined)
  useEffect(() => {
    const form = input.current?.form
    if (!form || !editor) return
    const written = () => JSON.stringify(editor.getJSON())
    const send = () => {
      sent.current = written()
    }
    const clear = () => {
      if (sent.current === undefined || sent.current === written()) {
        editor.commands.clearContent(true)
      }
      sent.current = undefined
    }
    form.addEventListener('submit', send)
    form.addEventListener('reset', clear)
    return () => {
      form.removeEventListener('submit', send)
      form.removeEventListener('reset', clear)
    }
  }, [editor])

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-bold text-foreground">{label}</span>
      <div className="rounded-md border border-input-border bg-card">
        <div
          role="group"
          aria-label="Formatting"
          className="flex flex-wrap gap-0.5 border-b border-border p-1"
        >
          {CONTROLS.map(({ icon, label: name, run }, i) => (
            <button
              key={name}
              type="button"
              aria-label={name}
              title={name}
              aria-pressed={active?.[i]}
              disabled={!editor}
              // Leaves the cursor in the text, so what is typed next is not lost.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => editor && run(editor)}
              className={cn(
                'grid size-8 place-items-center rounded-sm text-foreground hover:bg-muted',
                active?.[i] && 'bg-secondary text-secondary-foreground hover:bg-secondary-hover',
              )}
            >
              <Icon name={icon} size={16} aria-hidden />
            </button>
          ))}
        </div>
        <EditorContent editor={editor} />
      </div>
      <input ref={input} type="hidden" name={name} value={value} />
    </div>
  )
}
