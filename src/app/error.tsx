'use client'

import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'

/** Stands in for a page that failed to load. The cause is in the server's log, not here. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations('shell.error')
  return (
    <div role="alert" className="mx-auto max-w-[420px] px-6 py-20 text-center">
      <h1 className="text-[22px] font-extrabold tracking-tight">{t('title')}</h1>
      <p className="mt-2 mb-5 text-sm text-muted-foreground">{t('body')}</p>
      <Button variant="olive" onClick={reset}>
        {t('retry')}
      </Button>
    </div>
  )
}
