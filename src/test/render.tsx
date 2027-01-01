import { render as renderAlone, type RenderOptions } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { ENGLISH } from './messages'

export * from '@testing-library/react'

const InEnglish = ({ children }: { children: React.ReactNode }) => (
  <NextIntlClientProvider {...ENGLISH}>{children}</NextIntlClientProvider>
)

/** Testing Library's `render`, with the English catalogue in reach of what it draws. */
export const render = (ui: React.ReactNode, options?: Omit<RenderOptions, 'wrapper' | 'queries'>) =>
  renderAlone(ui, { ...options, wrapper: InEnglish })
