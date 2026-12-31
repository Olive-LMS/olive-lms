import { redirect } from 'next/navigation'
import { homeFor } from '@/lib/roles'
import { requireUser } from '@/server/auth/current-user'

export default async function RootPage() {
  redirect(homeFor((await requireUser()).role))
}
