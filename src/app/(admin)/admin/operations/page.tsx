import { requireRole } from '@/server/auth/current-user'

export default async function OperationsPage() {
  await requireRole('admin')
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Operations</h1>
      <p className="mt-2 text-sm text-muted-foreground">System operations and maintenance.</p>
    </>
  )
}
