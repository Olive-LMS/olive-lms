import { AppShell } from '@/components/olive/shell/app-shell'
import { NAV_BY_PERSONA } from '@/components/olive/shell/nav-config'
import { requireRole } from '@/server/auth/current-user'
import { countUnread } from '@/server/queries/notifications'

export default async function TeachLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole('educator', 'admin')
  return (
    <AppShell nav={NAV_BY_PERSONA.teach} user={user} unread={await countUnread(user.id)}>
      {children}
    </AppShell>
  )
}
