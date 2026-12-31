import { requireRole } from '@/server/auth/current-user'

export default async function CatalogPage() {
  await requireRole('admin')
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Catalog</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Courses and programs offered across the organization.
      </p>
    </>
  )
}
