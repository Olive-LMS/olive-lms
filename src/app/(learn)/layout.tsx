import { AppShell } from '@/components/olive/shell/app-shell'
import { NAV_BY_PERSONA } from '@/components/olive/shell/nav-config'
import { requireUser } from '@/server/auth/current-user'
import { countUnread } from '@/server/queries/notifications'

export default async function LearnLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()
  return (
    <AppShell nav={NAV_BY_PERSONA.learn} user={user} unread={await countUnread(user.id)}>
      {children}
    </AppShell>
  )
}
