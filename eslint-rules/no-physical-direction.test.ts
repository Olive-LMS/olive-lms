// @vitest-environment node
import { existsSync } from 'node:fs'
import { ESLint, type Linter } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

const RULE = 'olive/no-physical-direction'

let eslint: ESLint
beforeAll(async () => {
  // The configuration `pnpm lint` uses, with nothing added. Read here, where a busy machine has longer.
  eslint = new ESLint()
  await eslint.calculateConfigForFile('src/components/olive/example.tsx')
})

/** What the rule reports in `code`, each with what it says to write instead. */
async function found(code: string, path = 'src/components/olive/example.tsx') {
  const [result] = await eslint.lintText(code, { filePath: path })
  const fatal = result!.messages.find((message: Linter.LintMessage) => message.fatal)
  if (fatal) throw new Error(fatal.message)
  return result!.messages
    .filter((message) => message.ruleId === RULE)
    .map((message) =>
      /Write "(.*)" instead of "(.*)", so/s.exec(message.message)!.slice(1).reverse(),
    )
}

const classes = (names: string) => found(`export const A = () => <p className="${names}" />`)

describe('a class with a side in it is refused, and the logical one named', () => {
  it.each([
    ['ml-2', 'ms-2'],
    ['-mr-1.5', '-me-1.5'],
    ['ml-auto', 'ms-auto'],
    ['pl-[60px]', 'ps-[60px]'],
    ['pr-(--gap)', 'pe-(--gap)'],
    ['scroll-ml-4', 'scroll-ms-4'],
    ['scroll-pr-4', 'scroll-pe-4'],
    ['left-1/2', 'start-1/2'],
    ['-right-4', '-end-4'],
    ['right-auto', 'end-auto'],
    ['border-l', 'border-s'],
    ['border-r-2', 'border-e-2'],
    ['border-l-olive-mint', 'border-s-olive-mint'],
    ['rounded-l-[14px]', 'rounded-s-[14px]'],
    ['rounded-r', 'rounded-e'],
    ['rounded-tl-xl', 'rounded-ss-xl'],
    ['rounded-tr-xl', 'rounded-se-xl'],
    ['rounded-bl-xl', 'rounded-es-xl'],
    ['rounded-br-xl', 'rounded-ee-xl'],
    ['text-left', 'text-start'],
    ['text-right', 'text-end'],
    ['float-left', 'float-start'],
    ['clear-right', 'clear-end'],
    ['slide-in-from-right', 'slide-in-from-end'],
    ['slide-out-to-left-2', 'slide-out-to-start-2'],
    ['md:left-4', 'md:start-4'],
    ['!pl-4', '!ps-4'],
    ['data-[state=open]:focus:pl-4', 'data-[state=open]:focus:ps-4'],
    ['[&:hover]:pl-4', '[&:hover]:ps-4'],
    ['group-data-[side=left]/menu:pl-4', 'group-data-[side=left]/menu:ps-4'],
  ])('%s', async (physical, logical) => {
    expect(await classes(`flex ${physical} gap-2`)).toEqual([[physical, logical]])
  })

  it.each([
    ['a constant', "export const PAD = 'py-2 first:pl-3.5'"],
    ['a template', 'export const a = (n) => `first:pl-3.5 ${n}`'],
    ['what follows a value in one', 'export const a = (n) => `${n} first:pl-3.5`'],
    ['a choice', "export const a = (o) => cn('flex', o && 'first:pl-3.5')"],
    ['a variant', "export const v = cva('flex', { variants: { size: { sm: 'first:pl-3.5' } } })"],
  ])('wherever it is kept: %s', async (_where, code) => {
    expect(await found(code)).toEqual([['first:pl-3.5', 'first:ps-3.5']])
  })
})

describe('an inline style with a side in it is refused', () => {
  it.each([
    ['left: 4', 'left', 'insetInlineStart'],
    ["'right': 4", 'right', 'insetInlineEnd'],
    ['marginLeft: 4', 'marginLeft', 'marginInlineStart'],
    ['paddingRight: 4', 'paddingRight', 'paddingInlineEnd'],
    ["borderLeft: '1px solid'", 'borderLeft', 'borderInlineStart'],
    ['borderTopLeftRadius: 4', 'borderTopLeftRadius', 'borderStartStartRadius'],
    ["textAlign: 'right'", 'right', 'end'],
  ])('%s', async (style, physical, logical) => {
    expect(await found(`export const A = () => <p style={{ top: 0, ${style} }} />`)).toEqual([
      [physical, logical],
    ])
  })
})

describe('everything else is left alone', () => {
  it.each([
    [
      'logical classes',
      'ms-2 pe-4 start-0 -end-4 border-s rounded-ss-xl text-start px-4 inset-x-0',
    ],
    ['classes that only begin alike', 'mr pl place-items-center border-red border-transparent'],
    ['the side a menu is told it opened on', 'data-[side=left]:slide-in-from-right-2'],
    ['the other axis', 'top-0 bottom-0 mt-2 pb-4 border-t rounded-t-xl slide-in-from-top'],
  ])('%s', async (_what, names) => {
    expect(await classes(names)).toEqual([])
  })

  it.each([
    ['words', "export const a = 'right-to-left, left-over and left-hand'"],
    ['a side that is measured', 'export const a = (box) => box.left + box.right'],
    ['an object that is no style', 'export const a = { left: 1, right: 2 }'],
    ['logical styles', 'export const A = () => <p style={{ insetInlineStart: 0, top: 1 }} />'],
  ])('%s', async (_what, code) => {
    expect(await found(code)).toEqual([])
  })
})

describe('where it applies', () => {
  const covers = async (path: string) => {
    expect(existsSync(path), path).toBe(true)
    return (await found("export const a = 'pl-4'", path)).length > 0
  }

  it.each([
    'src/app/layout.tsx',
    'src/app/design-system/page.tsx',
    'src/app/(learn)/dashboard/page.tsx',
    'src/app/(teach)/teaching/roster/page.tsx',
    'src/app/(admin)/admin/page.tsx',
    'src/app/(auth)/sign-in/page.tsx',
    'src/components/ui/sheet.tsx',
    'src/components/olive/teaching/row-actions.tsx',
  ])('%s', async (path) => {
    expect(await covers(path)).toBe(true)
  })

  it.each(['src/components/ui/switch.test.tsx', 'src/lib/files.ts'])('not %s', async (path) => {
    expect(await covers(path)).toBe(false)
  })
})
