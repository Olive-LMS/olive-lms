import { requireRole } from '@/server/auth/current-user'

export default async function GradingPage() {
  await requireRole('educator', 'admin')
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Grading</h1>
      <p className="mt-2 text-sm text-muted-foreground">Submissions waiting for review.</p>
    </>
  )
}
