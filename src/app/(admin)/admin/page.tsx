import { requireRole } from '@/server/auth/current-user'

export default async function OrganizationPage() {
  await requireRole('admin')
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Organization</h1>
      <p className="mt-2 text-sm text-muted-foreground">Organization-wide settings and overview.</p>
    </>
  )
}
