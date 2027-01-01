// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { NextIntlClientProvider } from 'next-intl'
import type { ReactElement } from 'react'
import { describe, expect, it, vi } from 'vitest'

const { ClientMessages, EVERYWHERE } =
  await vi.importActual<typeof import('./client-messages')>('./client-messages')

/**
 * A client component reads its words from what the page sent it, and a page
 * sends no more than `ClientMessages` names. One that is left out is drawn as
 * its key, which neither the types nor a component's own test can see.
 */

const components = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.tsx') && !file.endsWith('.test.tsx'))
  .map((file) => `src/${file}`)

const source = (file: string) => readFileSync(file, 'utf8')
const isClient = (file: string) => /^'use client'/.test(source(file))

/** The files of ours that `file` imports for more than their types. */
function importsOf(file: string): string[] {
  const statements = source(file).matchAll(
    /(?:^(?:import|export) (?!type )[^']*?from |import\()'([@.][^']*)'/gm,
  )
  return [...statements].flatMap(([, from]) => {
    const at = from!.startsWith('@/')
      ? from!.replace('@/', 'src/')
      : path.join(path.dirname(file), from!)
    return [`${at}.tsx`, `${at}.ts`, `${at}/index.ts`].filter((found) => existsSync(found))
  })
}

/** The catalogue files that `file` and whatever it draws read, beyond those always sent. */
function needs(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return new Set()
  seen.add(file)
  const own = [...source(file).matchAll(/useTranslations\('(\w+)/g)].map(([, name]) => name!)
  const drawn = importsOf(file).flatMap((imported) => [...needs(imported, seen)])
  return new Set([...own, ...drawn].filter((name) => !EVERYWHERE.some((sent) => sent === name)))
}

const sentBy = (file: string) =>
  [...source(file).matchAll(/<ClientMessages of=\{\[([^\]]*)\]\}>/g)].flatMap(([, names]) =>
    [...names!.matchAll(/'(\w+)'/g)].map(([, name]) => name!),
  )

/** Every server component that draws a client component with words of its own. */
const borders = components
  .filter((file) => !isClient(file))
  .map((file) => {
    const drawn = importsOf(file).filter(isClient)
    return { file, needed: [...new Set(drawn.flatMap((client) => [...needs(client)]))].sort() }
  })
  .filter(({ needed }) => needed.length > 0)

describe('a client component', () => {
  it('is looked for where it is drawn', () => {
    expect(borders.map(({ file }) => file)).toContain('src/app/(learn)/dashboard/page.tsx')
    expect(borders.map(({ file }) => file)).toContain(
      'src/components/olive/lesson/lesson-block.tsx',
    )
  })

  it.each(borders)('is sent its messages by $file', ({ file, needed }) => {
    expect([...new Set(sentBy(file))].sort()).toEqual(needed)
  })
})

describe('ClientMessages', () => {
  it('sends what was asked for, what every page needs, and nothing else', async () => {
    const provider = (await ClientMessages({ of: ['lesson'], children: null })) as ReactElement<{
      messages: object
    }>
    expect(provider.type).toBe(NextIntlClientProvider)
    expect(Object.keys(provider.props.messages).sort()).toEqual(
      ['common', 'form', 'lesson', 'shell'].sort(),
    )
  })
})
