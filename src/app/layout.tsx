import type { Metadata } from 'next'
import { FONTS } from './fonts'
import './globals.css'

export const metadata: Metadata = {
  title: 'Olive',
  description: 'Open-source learning management and experience system',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={FONTS} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  )
}
