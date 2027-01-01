import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { THEME_SCRIPT } from '@/components/olive/theme'
import { DirectionProvider } from '@/components/ui/direction'
import { ClientMessages } from '@/i18n/client-messages'
import { currentInstitution } from '@/i18n/institution'
import { directionOf } from '@/lib/locale'
import { FONTS } from './fonts'
import './globals.css'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('shell.document')
  return { title: t('title'), description: t('description') }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale } = await currentInstitution()
  const dir = directionOf(locale)
  return (
    <html lang={locale} dir={dir} className={FONTS} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <DirectionProvider dir={dir}>
          <ClientMessages>{children}</ClientMessages>
        </DirectionProvider>
      </body>
    </html>
  )
}
