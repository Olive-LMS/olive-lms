'use client'

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'
import { useDirection } from './direction'

// Re-exported so call sites import both `Toaster` and `toast` from this
// wrapper and never reach for `sonner` directly — that's what lets the
// toast provider be swapped later without touching every call site.
export { toast } from 'sonner'

// No `theme` prop: this codebase has no `next-themes` provider (dark mode is
// a `.dark` class toggled by `olive/theme-toggle.tsx`), and the CLI's
// `useTheme()` call resolved to a hardcoded `'system'` with no provider
// mounted — dead weight that could disagree with the app's actual theme.
// `toastOptions.classNames` below are plain Tailwind utilities reading the
// same tokens as everything else, so they follow the `.dark` class
// correctly without needing sonner to know which theme is active.
const Toaster = ({ ...props }: ToasterProps) => {
  const dir = useDirection()
  return (
    <Sonner
      dir={dir}
      position={dir === 'rtl' ? 'bottom-left' : 'bottom-right'}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: 'rounded-2xl border border-border bg-card text-foreground shadow-card-lg',
          description: 'text-muted-foreground',
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
