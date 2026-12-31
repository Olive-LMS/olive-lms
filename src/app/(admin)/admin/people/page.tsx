import { requireRole } from '@/server/auth/current-user'

export default async function PeoplePage() {
  await requireRole('admin')
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">People</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        People across the organization and their roles.
      </p>
    </>
  )
}
