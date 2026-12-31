'use client'

import { Button } from '@/components/ui/button'

/** Stands in for a page that failed to load. The cause is in the server's log, not here. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-[420px] px-6 py-20 text-center">
      <h1 className="text-[22px] font-extrabold tracking-tight">Something went wrong</h1>
      <p className="mt-2 mb-5 text-sm text-muted-foreground">
        This page couldn’t be loaded. Trying again often works.
      </p>
      <Button variant="olive" onClick={reset}>
        Try again
      </Button>
    </div>
  )
}
