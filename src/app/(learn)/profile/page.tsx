import { requireUser } from '@/server/auth/current-user'

export default async function ProfilePage() {
  await requireUser()
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Profile</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Your personal details and public profile.
      </p>
    </>
  )
}
