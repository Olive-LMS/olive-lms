import { requireUser } from '@/server/auth/current-user'

export default async function SupportPage() {
  await requireUser()
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Support</h1>
      <p className="mt-2 text-sm text-muted-foreground">Help articles and ways to reach support.</p>
    </>
  )
}
