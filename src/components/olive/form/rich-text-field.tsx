'use client'

import { useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import { useTranslations } from 'next-intl'
import { Icon, type IconName } from '@/components/olive/icon'
import type { Messages } from '@/i18n/catalogue'
import type { RichText } from '@/fixtures/types'
import { RICH_TEXT } from '@/lib/rich-text'
import { cn } from '@/lib/utils'

const LINK = /^(https?:\/\/|mailto:)/i

function setLink(editor: Editor, question: string) {
  const current = String(editor.getAttributes('link').href ?? '')
  const typed = window.prompt(question, current)
  if (typed === null) return
  const text = typed.trim()
  const chain = editor.chain().focus().extendMarkRange('link')
  if (text === '') chain.unsetLink().run()
  else chain.setLink({ href: LINK.test(text) ? text : `https://${text}` }).run()
}

/** `is` names the mark or node a control turns on, when it turns one on. */
const CONTROLS: readonly {
  /** Also names its label, in the catalogue under `form.richText`. */
  icon: IconName & keyof Messages['form']['richText']
  run(editor: Editor, linkPrompt: string): void
  is?: [string, object?]
}[] = [
  { icon: 'bold', is: ['bold'], run: (e) => e.chain().focus().toggleBold().run() },
  {
    icon: 'italic',
    is: ['italic'],
    run: (e) => e.chain().focus().toggleItalic().run(),
  },
  {
    icon: 'heading',
    is: ['heading', { level: 2 }],
    run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    icon: 'subheading',
    is: ['heading', { level: 3 }],
    run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    icon: 'bullets',
    is: ['bulletList'],
    run: (e) => e.chain().focus().toggleBulletList().run(),
  },
  {
    icon: 'numbers',
    is: ['orderedList'],
    run: (e) => e.chain().focus().toggleOrderedList().run(),
  },
  {
    icon: 'quote',
    is: ['blockquote'],
    run: (e) => e.chain().focus().toggleBlockquote().run(),
  },
  { icon: 'link', is: ['link'], run: setLink },
  { icon: 'undo', run: (e) => e.chain().focus().undo().run() },
  { icon: 'redo', run: (e) => e.chain().focus().redo().run() },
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
  const t = useTranslations('form.richText')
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
          aria-label={t('formatting')}
          className="flex flex-wrap gap-0.5 border-b border-border p-1"
        >
          {CONTROLS.map(({ icon, run }, i) => (
            <button
              key={icon}
              type="button"
              aria-label={t(icon)}
              title={t(icon)}
              aria-pressed={active?.[i]}
              disabled={!editor}
              // Leaves the cursor in the text, so what is typed next is not lost.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => editor && run(editor, t('linkPrompt'))}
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
