import { render, screen } from '@/test/render'
import { describe, expect, it } from 'vitest'
import { RichTextView } from '@/components/olive/lesson/rich-text-view'
import { lessonBlocks } from '@/fixtures/material'
import { readRichText } from './rich-text'

const doc = (...content: object[]) => JSON.stringify({ type: 'doc', content })
const paragraph = (text: string, ...marks: object[]) => ({
  type: 'paragraph',
  content: [{ type: 'text', text, marks }],
})
const link = (href: string) => ({ type: 'link', attrs: { href } })

const read = (json: string) => {
  const reading = readRichText(json)
  if (!reading.ok) throw new Error(reading.problem)
  return reading.doc
}
const malformed = { ok: false, problem: 'malformed' }
const badLink = { ok: false, problem: 'badLink' }

describe('readRichText', () => {
  it('keeps formatting the editor can make', () => {
    const typed = doc(paragraph('Hello', { type: 'bold' }))
    expect(read(typed)?.content?.[0]?.content?.[0]).toMatchObject({
      text: 'Hello',
      marks: [{ type: 'bold' }],
    })
  })

  it.each([
    ['nothing', ''],
    ['white space', ' \n '],
    ['an empty paragraph', doc({ type: 'paragraph' })],
    ['only spaces', doc(paragraph(' \t\u00a0 '))],
  ])('finds no text in %s', (_name, typed) => {
    expect(readRichText(typed)).toEqual({ ok: true, doc: null })
  })

  it.each([
    ['something other than JSON', '<p>Hello</p>', malformed],
    ['JSON cut off part way', doc(paragraph('Hello')).slice(0, -2), malformed],
    [
      'a node it has no name for',
      doc({ type: 'iframe', attrs: { src: 'https://x.example' } }),
      malformed,
    ],
    ['a node in the wrong place', doc({ type: 'text', text: 'loose' }), malformed],
    ['part of a document', JSON.stringify(paragraph('Hello')), malformed],
    ['a script link', doc(paragraph('Hello', link('javascript:alert(1)'))), badLink],
    ['a script link in capitals', doc(paragraph('Hello', link('JaVaScRiPt:alert(1)'))), badLink],
    ['a script link on spaces', doc(paragraph(' ', link('javascript:alert(1)'))), badLink],
    ['a data link', doc(paragraph('Hello', link('data:text/html,x'))), badLink],
  ])('refuses %s', (_name, typed, reading) => {
    expect(readRichText(typed)).toEqual(reading)
  })

  it('refuses what is longer than 200,000 characters, and nothing shorter', () => {
    const empty = doc(paragraph('')).length
    const ofLength = (length: number) => doc(paragraph('a'.repeat(length - empty)))
    expect(read(ofLength(200_000))).not.toBeNull()
    expect(readRichText(ofLength(200_001))).toEqual({ ok: false, problem: 'tooLong' })
  })

  it('drops attributes the schema does not have', () => {
    const typed = doc({ ...paragraph('Hello'), attrs: { onclick: 'alert(1)' } })
    expect(JSON.stringify(read(typed))).not.toContain('onclick')
  })

  it('accepts every text block in the demo', () => {
    for (const block of lessonBlocks) {
      if (block.kind !== 'text') continue
      expect(read(JSON.stringify(block.data.doc)), block.id).not.toBeNull()
    }
  })
})

describe('RichTextView', () => {
  it('shows typed markup as text', () => {
    const typed = read(doc(paragraph('<img src=x onerror=alert(1)>')))!
    const { container } = render(<RichTextView doc={typed} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container).toHaveTextContent('<img src=x onerror=alert(1)>')
  })

  it('opens links without handing the new page this one', () => {
    const typed = read(doc(paragraph('Read this', link('https://example.com'))))!
    render(<RichTextView doc={typed} />)
    const anchor = screen.getByRole('link', { name: 'Read this' })
    expect(anchor).toHaveAttribute('href', 'https://example.com')
    expect(anchor.getAttribute('rel')).toContain('noopener')
  })
})
