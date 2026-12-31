import { CURRENT_USER_ID } from './users'
import type { Assignment, RichText, Submission } from './types'

const doc = (...paragraphs: string[]): RichText => ({
  type: 'doc',
  content: paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
})

/** The graded items students hand in. Every other one is only marked. */
export const assignments: readonly Assignment[] = [
  {
    gradeItemId: 'gitm_psy101_assignment_2',
    instructions: doc(
      'Propose a study you could run on campus in four weeks. Say what you would measure, who would take part, and what result would change your mind.',
      'Two pages is enough.',
    ),
    acceptsText: true,
    acceptsLink: true,
    acceptsFiles: true,
    latePolicy: 'accept',
    lateUntil: null,
    maxAttempts: null,
  },
  {
    gradeItemId: 'gitm_psy101_final_1',
    instructions: doc(
      'Choose one case from units 6 to 8. Compare how Freud and Adler would each have explained it, and say which explanation the evidence supports.',
      'Hand in your essay as text or as a file. You can hand it in twice, and your last attempt is the one that is marked.',
    ),
    acceptsText: true,
    acceptsLink: false,
    acceptsFiles: true,
    latePolicy: 'until',
    lateUntil: '2026-06-17T23:59:00.000Z',
    maxAttempts: 2,
  },
  {
    gradeItemId: 'gitm_soc101_assignment_1',
    instructions: null,
    acceptsText: false,
    acceptsLink: true,
    acceptsFiles: true,
    latePolicy: 'refuse',
    lateUntil: null,
    maxAttempts: 1,
  },
]

export const submissions: readonly Submission[] = [
  {
    id: 'sub_donna_psy101_a2_1',
    gradeItemId: 'gitm_psy101_assignment_2',
    userId: CURRENT_USER_ID,
    attempt: 1,
    body: doc('Do students who sleep less remember less of a lecture? A first outline.'),
    link: null,
    submittedAt: '2026-05-02T15:20:00.000Z',
  },
  // After the due date, so the demo has a late one.
  {
    id: 'sub_donna_psy101_a2_2',
    gradeItemId: 'gitm_psy101_assignment_2',
    userId: CURRENT_USER_ID,
    attempt: 2,
    body: doc(
      'I will ask forty students to log their sleep for two weeks and take a short quiz after each lecture.',
      'If quiz scores do not fall as sleep falls, my hypothesis is wrong.',
    ),
    link: 'https://example.com/sleep-study',
    submittedAt: '2026-05-05T08:05:00.000Z',
  },
]
