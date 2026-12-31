import { requireUser } from '@/server/auth/current-user'

export default async function MessagesPage() {
  await requireUser()
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Messages</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Conversations with instructors and classmates.
      </p>
    </>
  )
}
