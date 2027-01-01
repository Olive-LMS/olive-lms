import type { Metadata } from 'next'
import { THEME_SCRIPT } from '@/components/olive/theme'
import { FONTS } from './fonts'
import './globals.css'

export const metadata: Metadata = {
  title: 'Olive',
  description: 'Open-source learning management and experience system',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={FONTS} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
