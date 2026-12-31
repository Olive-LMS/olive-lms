import { requireUser } from '@/server/auth/current-user'

export default async function SettingsPage() {
  await requireUser()
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Settings</h1>
      <p className="mt-2 text-sm text-muted-foreground">Account and notification preferences.</p>
    </>
  )
}
