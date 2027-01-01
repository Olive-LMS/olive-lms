import { getTranslations } from 'next-intl/server'
import { requireUser } from '@/server/auth/current-user'

export default async function SettingsPage() {
  await requireUser()
  const t = await getTranslations('settings')
  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">{t('title')}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t('about')}</p>
    </>
  )
}
