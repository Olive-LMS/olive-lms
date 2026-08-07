import { AppShell } from '@/components/olive/shell/app-shell'
import { NAV_BY_PERSONA } from '@/components/olive/shell/nav-config'

export default function TeachLayout({ children }: { children: React.ReactNode }) {
  return <AppShell nav={NAV_BY_PERSONA.teach}>{children}</AppShell>
}
