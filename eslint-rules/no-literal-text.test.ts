// @vitest-environment node
import { existsSync } from 'node:fs'
import { ESLint, type Linter } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

const RULE = 'olive/no-literal-text'

let eslint: ESLint
beforeAll(async () => {
  // The configuration `pnpm lint` uses, with nothing added. Read here, where a busy machine has longer.
  eslint = new ESLint()
  await eslint.calculateConfigForFile('src/components/olive/example.tsx')
})

/** The text the rule reports in `code`, as if `code` were the file at `path`. */
async function found(code: string, path = 'src/components/olive/example.tsx') {
  const [result] = await eslint.lintText(code, { filePath: path })
  const fatal = result!.messages.find((message: Linter.LintMessage) => message.fatal)
  if (fatal) throw new Error(fatal.message)
  return result!.messages
    .filter((message) => message.ruleId === RULE)
    .map((message) => /Put "(.*)" in/s.exec(message.message)![1])
}

describe('interface text in the code is found', () => {
  it.each([
    ['text in an element', 'export const A = () => <p>Save note</p>', 'Save note'],
    ['a single word of it', 'export const A = () => <p>{1} min</p>', 'min'],
    ['a string child', "export const A = () => <p>{'save'}</p>", 'save'],
    ['either side of a choice', "export const A = (o) => <p>{o ? 'open' : null}</p>", 'open'],
    ['what stands in for nothing', "export const A = (o) => <p>{o ?? 'none'}</p>", 'none'],
    ['what is there on a condition', "export const A = (o) => <p>{o && 'late'}</p>", 'late'],
    ['a template child', 'export const A = (o) => <p>{`${o} ago`}</p>', '0 ago'],
    ['a joined child', "export const A = (o) => <p>{o + ' ago'}</p>", 'ago'],
    ['a label', 'export const A = () => <nav aria-label="courses" />', 'courses'],
    ['what a value is read as', 'export const A = () => <i aria-valuetext="half" />', 'half'],
    ['a placeholder', 'export const A = () => <input placeholder="name" />', 'name'],
    ['a description', 'export const A = () => <img src="a" alt="a frog" />', 'a frog'],
    ['a label in a list', "export const NAV = [{ href: '/', label: 'home' }]", 'home'],
    ['a label with a default', "export const a = ({ label = 'more' }) => label", 'more'],
    ['a map of labels', "export const STATE = { done: 'Complete' }", 'Complete'],
    ['a sentence given to a function', "saved('note added')", 'note added'],
    ['a sentence answered', "export const a = () => 'Nothing here'", 'Nothing here'],
    [
      'one written in lower case',
      "export const a = () => 'nothing here yet.'",
      'nothing here yet.',
    ],
    ['one built around a value', 'export const a = (n) => `Unit ${n}`', 'Unit 0'],
    ['one of another type', "export const a = { message: 'gone' satisfies string }", 'gone'],
    ['one added to a value', 'export const a = (n) => `${n}, has an event`', '0, has an event'],
  ])('%s', async (_what, code, text) => {
    expect(await found(code)).toEqual([text])
  })
})

describe('everything else is left alone', () => {
  it.each([
    ['a message', "export const A = ({ t }) => <p aria-label={t('a.b')}>{t('title')}</p>"],
    ['a mark that is no word', 'export const A = (o) => <p>{o} · {o ?? "—"} / 5</p>'],
    ['classes', "export const A = (o) => <p className={o ? 'flex, gap-2' : `p-${o}`} />"],
    ['classes of parts', "export const A = () => <B classNames={{ title: 'text-sm' }} />"],
    ['the name of a choice', 'export const A = () => <B variant="ghost" type="submit" />'],
    ['an address', 'export const a = (id) => ({ label: null, href: `/courses/${id}` })'],
    ['a key that was pressed', "export const a = (e) => e.key === 'Enter'"],
    ['a case', "export const a = (k) => { switch (k) { case 'ArrowLeft': return 1 } }"],
    ['a property', "export const a = (o) => o['Content-Type']"],
    ['what is thrown', "export const a = () => { throw new Error('No such course.') }"],
    ['a directive', "'use client'\nexport const a = 1"],
    ['the key of a message', "export const a = { message: 'a.b' satisfies MessageKey }"],
    ['a type', "export type A = { title: 'Mr' | 'Ms' }"],
  ])('%s', async (_what, code) => {
    expect(await found(code)).toEqual([])
  })
})

describe('where it applies', () => {
  const covers = async (path: string) => {
    expect(existsSync(path), path).toBe(true)
    return (await found("export const label = 'Open'", path)).length > 0
  }

  it.each([
    'src/app/layout.tsx',
    'src/app/error.tsx',
    'src/app/(learn)/dashboard/page.tsx',
    'src/app/(learn)/courses/[course]/page.tsx',
    'src/app/api/files/route.ts',
    'src/components/ui/sheet.tsx',
    'src/components/olive/shell/app-shell.tsx',
    'src/components/olive/lesson/notes-panel.tsx',
    'src/lib/files.ts',
    'src/server/form.ts',
    'src/server/derive/grade-weeks.ts',
    'src/server/learning/lesson-actions.ts',
    'src/server/operations/notes.ts',
    'src/server/queries/dashboard.ts',
  ])('covers %s', async (path) => {
    expect(await covers(path)).toBe(true)
  })

  it.each([
    'src/app/(teach)/teaching/page.tsx',
    'src/app/(admin)/admin/page.tsx',
    'src/components/olive/lesson/notes-panel.test.tsx',
  ])('does not cover %s', async (path) => {
    expect(await covers(path)).toBe(false)
  })
})
