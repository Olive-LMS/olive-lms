import { useTranslations } from 'next-intl'
import { AppHeader } from './app-header'
import { Fab } from './fab'
import { MobileNav } from './mobile-nav'
import { SidebarRail } from './sidebar-rail'
import { Toaster } from '@/components/ui/sonner'
import { workspacesFor, type Role } from '@/lib/roles'
import type { NavItem } from './nav-config'

/**
 * The application frame. It receives its navigation rather than choosing it,
 * so it makes no decision based on who is signed in: each route group supplies
 * one of three configs from its own layout, along with the person to name in
 * the account menu. Kept a server component so `children`
 * stay server-rendered; the rail, header, compact bottom bar, FAB and Toaster
 * are the client components it composes.
 */
export function AppShell({
  nav,
  user,
  unread,
  children,
}: {
  nav: readonly NavItem[]
  user: { initials: string; role: Role }
  unread: number
  children: React.ReactNode
}) {
  const t = useTranslations('shell')
  return (
    <div className="relative grid min-h-screen grid-cols-1 grid-rows-[var(--header-h)_1fr] bg-card md:grid-cols-[var(--sidebar-w)_1fr]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:start-2 focus:z-50 focus:rounded-full focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-bold"
      >
        {t('skipToContent')}
      </a>
      <div className="hidden md:contents">
        <SidebarRail nav={nav} />
      </div>
      <AppHeader initials={user.initials} workspaces={workspacesFor(user.role)} unread={unread} />
      <main id="main" role="main" className="relative col-start-1 min-w-0 md:col-start-2">
        <div className="min-h-[calc(100vh-var(--header-h))] bg-muted px-5 py-6 pb-24 shadow-card md:rounded-ss-xl md:px-9 md:py-7">
          {children}
        </div>
      </main>
      <MobileNav nav={nav} />
      <Fab />
      <Toaster containerAriaLabel={t('toasts')} />
    </div>
  )
}
