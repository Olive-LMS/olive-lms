import { describe, expect, it } from 'vitest'
import { homeFor, workspacesFor } from './roles'

describe('roles', () => {
  it('sends each role to its own area', () => {
    expect(homeFor('learner')).toBe('/dashboard')
    expect(homeFor('educator')).toBe('/teaching')
    expect(homeFor('admin')).toBe('/admin')
  })

  it('offers each role only the areas it can open', () => {
    const areas = (role: Parameters<typeof workspacesFor>[0]) =>
      workspacesFor(role).map((w) => w.href)
    expect(areas('learner')).toEqual(['/dashboard'])
    expect(areas('educator')).toEqual(['/dashboard', '/teaching'])
    expect(areas('admin')).toEqual(['/dashboard', '/teaching', '/admin'])
  })
})
