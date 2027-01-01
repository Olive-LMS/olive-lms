import type { IconName } from '@/components/olive/icon'

export type NavItem = {
  id: string
  label: string
  href: string
  icon: IconName
  /**
   * Extra path prefixes that light this item up. Screens without a nav entry
   * of their own — notifications, profile, search — would otherwise leave the
   * sidebar with nothing marked current. `href` always matches; these are
   * additional.
   */
  matches?: readonly string[]
}

export type Persona = 'learn' | 'teach' | 'admin'

export const LEARNER_NAV: readonly NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    href: '/dashboard',
    icon: 'graduate',
    matches: ['/notifications'],
  },
  { id: 'courses', label: 'Courses', href: '/courses', icon: 'book', matches: ['/search'] },
  { id: 'planner', label: 'Planner', href: '/planner', icon: 'calendar' },
  { id: 'messages', label: 'Messages', href: '/messages', icon: 'community' },
  { id: 'grades', label: 'Grades', href: '/grades', icon: 'list' },
  {
    id: 'settings',
    label: 'Settings',
    href: '/settings',
    icon: 'gear',
    matches: ['/profile', '/support'],
  },
]

export const EDUCATOR_NAV: readonly NavItem[] = [
  { id: 'teaching', label: 'Teaching', href: '/teaching', icon: 'graduate' },
  { id: 'content', label: 'Content', href: '/teaching/content', icon: 'book' },
  { id: 'grading', label: 'Grading', href: '/teaching/grading', icon: 'list' },
  { id: 'roster', label: 'Roster', href: '/teaching/roster', icon: 'community' },
  { id: 'insights', label: 'Insights', href: '/teaching/insights', icon: 'doc' },
]

export const ADMIN_NAV: readonly NavItem[] = [
  { id: 'organization', label: 'Org', href: '/admin', icon: 'gear' },
  { id: 'people', label: 'People', href: '/admin/people', icon: 'community' },
  { id: 'catalog', label: 'Catalog', href: '/admin/catalog', icon: 'book' },
  { id: 'identity', label: 'Identity', href: '/admin/identity', icon: 'lock' },
  { id: 'operations', label: 'Ops', href: '/admin/operations', icon: 'cloud' },
]

export const NAV_BY_PERSONA: Record<Persona, readonly NavItem[]> = {
  learn: LEARNER_NAV,
  teach: EDUCATOR_NAV,
  admin: ADMIN_NAV,
}

/** True when `pathname` is `prefix` itself or a descendant of it. */
function isUnder(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

/**
 * The nav item a pathname belongs to, or null.
 *
 * Longest prefix wins, so a nav whose items nest (`/admin` and
 * `/admin/people`) marks the most specific one rather than whichever happens
 * to be declared first.
 */
export function activeNavId(nav: readonly NavItem[], pathname: string): string | null {
  let best: { id: string; length: number } | null = null
  for (const item of nav) {
    for (const prefix of [item.href, ...(item.matches ?? [])]) {
      if (isUnder(pathname, prefix) && (best === null || prefix.length > best.length)) {
        best = { id: item.id, length: prefix.length }
      }
    }
  }
  return best?.id ?? null
}

/**
 * The most destinations a 375px bottom bar holds at a comfortable touch target:
 * with the theme toggle beside them, five make six items of 62px each. The
 * overflow lives in the avatar menu instead.
 */
export const MOBILE_NAV_LIMIT = 5

export function mobileNav(nav: readonly NavItem[]): readonly NavItem[] {
  return nav.length <= MOBILE_NAV_LIMIT ? nav : nav.slice(0, MOBILE_NAV_LIMIT)
}
