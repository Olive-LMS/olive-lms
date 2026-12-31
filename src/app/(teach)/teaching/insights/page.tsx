import { requireRole } from '@/server/auth/current-user'

export default async function InsightsPage() {
  await requireRole('educator', 'admin')
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Insights</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Engagement and performance across your courses.
      </p>
    </>
  )
}
