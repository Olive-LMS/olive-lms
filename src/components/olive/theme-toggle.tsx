'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Icon } from './icon'

/**
 * Minimal toggle so the dark palette is verifiable now. A persisted,
 * system-aware preference is later work.
 */
export function ThemeToggle() {
  const [dark, setDark] = useState(false)
  return (
    <Button
      variant="outline"
      size="sm"
      aria-label="Toggle dark mode"
      onClick={() => {
        const next = !dark
        setDark(next)
        document.documentElement.classList.toggle('dark', next)
      }}
    >
      <Icon name={dark ? 'flame' : 'leaf'} size={14} />
      {dark ? 'Light' : 'Dark'}
    </Button>
  )
}
