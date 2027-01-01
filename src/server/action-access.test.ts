import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * A server action can be called by anyone who can send a request, whichever
 * page it is used on. Nothing on screen shows one that forgot to ask who.
 */
const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'))
  .filter((f) => /^'use server'/m.test(readFileSync(`src/${f}`, 'utf8')))
  .filter((f) => f !== 'server/auth/actions.ts') // signing in, which nobody has done yet

const GUARD =
  /^\s*const (user|\{ (user, )?(course|lesson|assignment) \}) = await (requireTaughtCourse|requireRole|requireOpenLesson|requireOpenAssignment)\(/

/** Asks only who it is, which is enough when an operation decides the rest. */
const SIGNED_IN = 'const user = await requireUser()'

describe('who may call a server action', () => {
  it('finds the action files', () => {
    expect(files.length).toBeGreaterThanOrEqual(5)
  })

  it.each(files)('every action in %s asks first', (file) => {
    const source = readFileSync(`src/${file}`, 'utf8')
    const actions = source.split(/^export async function /m).slice(1)
    expect(actions.length).toBeGreaterThan(0)
    // Any other way of exporting one would go unread by the split above.
    expect(source.match(/^export /gm)).toHaveLength(actions.length)
    for (const action of actions) {
      const name = action.slice(0, action.indexOf('('))
      const body = action.slice(
        action.indexOf('Promise<FormState> {\n') + 'Promise<FormState> {\n'.length,
      )
      const first = body.split('\n')[0]!
      if (first.trim() !== SIGNED_IN) {
        expect(first, name).toMatch(GUARD)
        continue
      }
      expect(body, `${name} passes on who is asking`).toMatch(/await \w*[oO]perations\.\w+\(user,/)
      expect(body, `${name} leaves the database to the operation`).not.toMatch(/\bgetDb\b/)
    }
  })
})
