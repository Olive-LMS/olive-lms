import { describe, it, expect } from 'vitest'
import {
  ADMIN_NAV,
  EDUCATOR_NAV,
  LEARNER_NAV,
  MOBILE_NAV_LIMIT,
  activeNavId,
  mobileNav,
} from './nav-config'

describe('activeNavId', () => {
  it('matches a nav item by its own href', () => {
    expect(activeNavId(LEARNER_NAV, '/courses')).toBe('courses')
  })

  it('keeps the parent item active on a nested route', () => {
    expect(activeNavId(LEARNER_NAV, '/courses/psy101/units/3/lessons/5')).toBe('courses')
  })

  it('activates an item from an aliased route', () => {
    // The design lights Dashboard for notifications and Settings for the
    // profile, so the sidebar never goes blank on a screen that has no nav
    // entry of its own.
    expect(activeNavId(LEARNER_NAV, '/notifications')).toBe('dashboard')
    expect(activeNavId(LEARNER_NAV, '/profile')).toBe('settings')
    expect(activeNavId(LEARNER_NAV, '/support')).toBe('settings')
    expect(activeNavId(LEARNER_NAV, '/search')).toBe('courses')
  })

  it('does not match a path that merely shares a textual prefix', () => {
    // '/administration' starts with '/admin' as a string but is not inside it
    // as a route. Without the separator check, a plain startsWith would light
    // the Org item on a page that has nothing to do with it.
    expect(activeNavId(ADMIN_NAV, '/administration')).toBeNull()
  })

  it('returns null for a route no item claims', () => {
    expect(activeNavId(LEARNER_NAV, '/nowhere')).toBeNull()
  })

  it('prefers the longest matching prefix', () => {
    const nav = [
      { id: 'org', label: 'Org', href: '/admin', icon: 'gear' },
      { id: 'users', label: 'Users', href: '/admin/users', icon: 'community' },
    ] as const
    expect(activeNavId(nav, '/admin/users/42')).toBe('users')
  })

  it('resolves every persona nav without collisions', () => {
    for (const nav of [LEARNER_NAV, EDUCATOR_NAV, ADMIN_NAV]) {
      const ids = nav.map((i) => i.id)
      expect(new Set(ids).size, `duplicate id in ${ids.join(', ')}`).toBe(ids.length)
      for (const item of nav) {
        expect(activeNavId(nav, item.href)).toBe(item.id)
      }
    }
  })
})

describe('mobileNav', () => {
  it('caps the bottom bar at five destinations', () => {
    // Six targets across 375px is 62px each, below a comfortable touch
    // target. Settings is the one that moves, into the avatar menu.
    expect(mobileNav(LEARNER_NAV)).toHaveLength(MOBILE_NAV_LIMIT)
    expect(mobileNav(LEARNER_NAV).map((i) => i.id)).not.toContain('settings')
  })

  it('leaves a nav that already fits untouched', () => {
    const nav = LEARNER_NAV.slice(0, 3)
    expect(mobileNav(nav)).toEqual(nav)
  })
})
