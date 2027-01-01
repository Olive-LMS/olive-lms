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

/**
 * The only handlers that answer without asking who is there: what watches a
 * server has no account.
 */
const UNGATED = ['api/health/live/route.ts', 'api/health/ready/route.ts']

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

  it('every address that is not a page asks who is there first', () => {
    const routes = readdirSync('src/app', { recursive: true, encoding: 'utf8' })
      .filter((f) => /(^|\/)route\.[jt]sx?$/.test(f))
      // Signing in, which nobody has done yet.
      .filter((f) => f !== 'api/auth/[...all]/route.ts')
    expect(routes).toEqual(expect.arrayContaining(UNGATED))
    const gated = routes.filter((f) => !UNGATED.includes(f))
    expect(gated.length).toBeGreaterThanOrEqual(2)
    for (const file of gated) {
      const handlers = read(file)
        .split(/^export async function (?=[A-Z]+\()/m)
        .slice(1)
      expect(handlers.length, file).toBeGreaterThan(0)
      // Any other way of exporting one would go unread by the split above.
      expect(read(file).match(/^export (?!const dynamic )/gm), file).toHaveLength(handlers.length)
      for (const handler of handlers) {
        const body = handler.slice(handler.indexOf('Promise<Response> {\n') + 20)
        expect(body.trim().split('\n')[0], file).toBe('const user = await getCurrentUser()')
      }
    }
  })

  it.each(UNGATED)('%s, which asks nobody, only answers GET', (file) => {
    expect(read(file).match(/^export .*/gm)).toEqual([
      "export const dynamic = 'force-dynamic'",
      expect.stringMatching(/^export (async )?function GET\(\)/),
    ])
  })
})
