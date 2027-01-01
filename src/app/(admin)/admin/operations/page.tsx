import { getEnv } from '@/lib/env'
import { createEmailTransport } from '@/server/adapters/email'
import { requireRole } from '@/server/auth/current-user'

export default async function OperationsPage() {
  await requireRole('admin')
  const email = createEmailTransport(getEnv())
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Operations</h1>
      <p className="mt-2 text-sm text-muted-foreground">System operations and maintenance.</p>
      <p className="mt-4 text-sm">{email ? 'Email is configured.' : 'Email is not configured.'}</p>
    </>
  )
}
