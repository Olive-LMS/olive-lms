import { requireRole } from '@/server/auth/current-user'

export default async function IdentityPage() {
  await requireRole('admin')
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Identity</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Authentication and identity provider settings.
      </p>
    </>
  )
}
