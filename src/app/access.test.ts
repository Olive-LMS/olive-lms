import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Next renders a page without its layout when someone moves between two pages
 * that share one, so a page that leaves the check to its layout can be read by
 * people it was not meant for. Nothing on screen shows the difference.
 */
const GUARDS = {
  '(learn)': 'await requireUser()',
  '(teach)': "await requireRole('educator', 'admin')",
  '(admin)': "await requireRole('admin')",
} as const

/** Pages anyone may open, signed in or not. */
const PUBLIC = ['(auth)/setup/page.tsx', '(auth)/sign-in/page.tsx', 'design-system/page.tsx']

const files = readdirSync('src/app', { recursive: true, encoding: 'utf8' })
  .filter((f) => /(^|\/)(page|layout)\.tsx$/.test(f))
  .sort()
const read = (file: string) => readFileSync(`src/app/${file}`, 'utf8')

describe('who may open a page', () => {
  for (const [group, guard] of Object.entries(GUARDS)) {
    const guarded = files.filter((f) => f.startsWith(`${group}/`))

    it(`${group} has pages to check`, () => {
      expect(guarded.length).toBeGreaterThan(1)
    })

    it.each(guarded)('%s checks for itself', (file) => {
      // The first statement of the component, so nothing is read before it.
      const body = read(file).split(/export default async function \w+\([\s\S]*?\) \{\n/)[1]
      expect(body?.split('\n')[0]).toContain(guard)
    })
  }

  it('leaves no page outside a guarded area without being listed as public', () => {
    const outside = files.filter(
      (f) => f.endsWith('page.tsx') && !Object.keys(GUARDS).some((g) => f.startsWith(`${g}/`)),
    )
    expect(outside).toEqual([...PUBLIC, 'page.tsx'].sort())
    expect(read('page.tsx')).toContain('await requireUser()')
  })
})
