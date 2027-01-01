/** What a person may do across the whole institution, least to most. */
export const ROLES = ['learner', 'educator', 'admin'] as const
export type Role = (typeof ROLES)[number]

export type Workspace = { id: 'learning' | 'teaching' | 'administration'; href: string }

const LEARNING: Workspace = { id: 'learning', href: '/dashboard' }
const TEACHING: Workspace = { id: 'teaching', href: '/teaching' }
const ADMINISTRATION: Workspace = { id: 'administration', href: '/admin' }

const WORKSPACES: Record<Role, readonly Workspace[]> = {
  learner: [LEARNING],
  educator: [LEARNING, TEACHING],
  admin: [LEARNING, TEACHING, ADMINISTRATION],
}

/** The areas a role can open. Every role can be enrolled in a course, so every role learns. */
export function workspacesFor(role: Role): readonly Workspace[] {
  return WORKSPACES[role]
}

/** Where someone lands after signing in: the area specific to their role. */
export function homeFor(role: Role): string {
  return WORKSPACES[role].at(-1)!.href
}
