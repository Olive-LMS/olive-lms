import type { LessonBlock, RichText } from './types'

const text = (value: string, ...marks: string[]): RichText => ({
  type: 'text',
  text: value,
  ...(marks.length > 0 && { marks: marks.map((type) => ({ type })) }),
})
const paragraph = (...content: (string | RichText)[]): RichText => ({
  type: 'paragraph',
  content: content.map((part) => (typeof part === 'string' ? text(part) : part)),
})
const heading = (value: string): RichText => ({
  type: 'heading',
  attrs: { level: 2 },
  content: [text(value)],
})
const list = (type: 'bulletList' | 'orderedList', ...items: string[]): RichText => ({
  type,
  content: items.map((item) => ({ type: 'listItem', content: [paragraph(item)] })),
})
const doc = (...content: RichText[]) => ({ doc: { type: 'doc', content } })

/** What the demo's lessons are made of. A lesson with no row here is empty. */
export const lessonBlocks: readonly LessonBlock[] = [
  {
    id: 'blk_psy101_6_1_1',
    lessonId: 'lsn_psy101_6_1',
    ordinal: 1,
    kind: 'text',
    data: doc(
      paragraph(
        'Early intervention means offering help when difficulties first appear, ',
        text('before', 'italic'),
        ' they become a settled pattern. The first clinics to work this way opened in Vienna in the 1920s, and their disagreements still shape the field.',
      ),
      heading('Two starting points'),
      list(
        'bulletList',
        'Freud looked for the cause of a difficulty in a person’s early life.',
        'Adler looked at where a person belonged: family, school and community.',
      ),
      heading('Why it matters in practice'),
      paragraph(
        'A clinician who starts from the past asks when this began. One who starts from belonging asks who else is affected. ',
        text('Good early work usually asks both.', 'bold'),
      ),
    ),
  },
  {
    id: 'blk_psy101_6_2_1',
    lessonId: 'lsn_psy101_6_2',
    ordinal: 1,
    kind: 'video',
    data: { url: '/demo/introduction-to-psychology.webm' },
  },
  {
    id: 'blk_psy101_6_2_2',
    lessonId: 'lsn_psy101_6_2',
    ordinal: 2,
    kind: 'text',
    data: doc(
      heading('Before you move on'),
      list(
        'orderedList',
        'Say in one sentence how Jung’s unconscious differs from Freud’s.',
        'Find an archetype in a film or a book you know well.',
        'Note one thing about the idea that you are not convinced by.',
      ),
    ),
  },
  {
    id: 'blk_psy101_6_3_1',
    lessonId: 'lsn_psy101_6_3',
    ordinal: 1,
    kind: 'text',
    data: doc(
      paragraph('Check that you can explain each of these without looking it up:'),
      list(
        'bulletList',
        'The collective unconscious',
        'Archetypes',
        'The difference between a symbol and a sign',
      ),
    ),
  },
]
