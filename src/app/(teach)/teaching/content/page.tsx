import { requireRole } from '@/server/auth/current-user'

export default async function ContentPage() {
  await requireRole('educator', 'admin')
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Content</h1>
      <p className="mt-2 text-sm text-muted-foreground">Lessons and materials for your courses.</p>
    </>
  )
}
