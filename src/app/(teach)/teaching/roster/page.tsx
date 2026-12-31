import { requireRole } from '@/server/auth/current-user'

export default async function RosterPage() {
  await requireRole('educator', 'admin')
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Roster</h1>
      <p className="mt-2 text-sm text-muted-foreground">Students enrolled in your courses.</p>
    </>
  )
}
