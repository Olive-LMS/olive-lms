import { requireRole } from '@/server/auth/current-user'

export default async function TeachingPage() {
  await requireRole('educator', 'admin')
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Teaching</h1>
      <p className="mt-2 text-sm text-muted-foreground">Courses you teach and their status.</p>
    </>
  )
}
