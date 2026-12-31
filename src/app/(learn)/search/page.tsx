import { requireUser } from '@/server/auth/current-user'

export default async function SearchPage() {
  await requireUser()
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Search</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Search results across courses and content.
      </p>
    </>
  )
}
