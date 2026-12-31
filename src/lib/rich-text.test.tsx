import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RichTextView } from '@/components/olive/lesson/rich-text-view'
import { lessonBlocks } from '@/fixtures/material'
import { parseRichText } from './rich-text'

const doc = (...content: object[]) => JSON.stringify({ type: 'doc', content })
const paragraph = (text: string, ...marks: object[]) => ({
  type: 'paragraph',
  content: [{ type: 'text', text, marks }],
})
const link = (href: string) => ({ type: 'link', attrs: { href } })

describe('parseRichText', () => {
  it('keeps formatting the editor can make', () => {
    const typed = doc(paragraph('Hello', { type: 'bold' }))
    expect(parseRichText(typed)?.content?.[0]?.content?.[0]).toMatchObject({
      text: 'Hello',
      marks: [{ type: 'bold' }],
    })
  })

  it.each([
    ['nothing', ''],
    ['something other than JSON', '<p>Hello</p>'],
    ['only spaces', doc(paragraph('   '))],
    ['a node it has no name for', doc({ type: 'iframe', attrs: { src: 'https://x.example' } })],
    ['a node in the wrong place', doc({ type: 'text', text: 'loose' })],
    ['part of a document', JSON.stringify(paragraph('Hello'))],
    ['a script link', doc(paragraph('Hello', link('javascript:alert(1)')))],
    ['a script link in capitals', doc(paragraph('Hello', link('JaVaScRiPt:alert(1)')))],
    ['a data link', doc(paragraph('Hello', link('data:text/html,x')))],
  ])('refuses %s', (_name, typed) => {
    expect(parseRichText(typed)).toBeNull()
  })

  it('drops attributes the schema does not have', () => {
    const typed = doc({ ...paragraph('Hello'), attrs: { onclick: 'alert(1)' } })
    expect(JSON.stringify(parseRichText(typed))).not.toContain('onclick')
  })

  it('accepts every text block in the demo', () => {
    for (const block of lessonBlocks) {
      if (block.kind !== 'text') continue
      expect(parseRichText(JSON.stringify(block.data.doc)), block.id).not.toBeNull()
    }
  })
})

describe('RichTextView', () => {
  it('shows typed markup as text', () => {
    const typed = parseRichText(doc(paragraph('<img src=x onerror=alert(1)>')))!
    const { container } = render(<RichTextView doc={typed} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container).toHaveTextContent('<img src=x onerror=alert(1)>')
  })

  it('opens links without handing the new page this one', () => {
    const typed = parseRichText(doc(paragraph('Read this', link('https://example.com'))))!
    render(<RichTextView doc={typed} />)
    const anchor = screen.getByRole('link', { name: 'Read this' })
    expect(anchor).toHaveAttribute('href', 'https://example.com')
    expect(anchor.getAttribute('rel')).toContain('noopener')
  })
})
