'use client'

import { useSyncExternalStore } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Icon } from './icon'
import { THEME_KEY } from './theme'

/** The `dark` class on `<html>` is the theme, so every toggle reads it from there. */
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributeFilter: ['class'] })
  return () => observer.disconnect()
}

const isDark = () => document.documentElement.classList.contains('dark')

function choose(dark: boolean) {
  document.documentElement.classList.toggle('dark', dark)
  try {
    localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light')
  } catch {
    // Storage is blocked or full: the choice lasts until the page is reloaded.
  }
}

/**
 * Switches between the light and dark themes and remembers the choice in this
 * browser. `placement` picks the shape: a button on a page, an icon at the foot
 * of the navigation rail, or an item in the compact bottom bar.
 */
export function ThemeToggle({ placement = 'page' }: { placement?: 'page' | 'rail' | 'bar' }) {
  const t = useTranslations('shell.theme')
  const dark = useSyncExternalStore(subscribe, isDark, () => false)
  const icon = dark ? 'flame' : 'leaf'
  const props = {
    type: 'button',
    'aria-label': t('label'),
    'aria-pressed': dark,
    onClick: () => choose(!dark),
  } as const

  if (placement === 'rail') {
    return (
      <button
        {...props}
        className="mb-1 grid size-9 place-items-center rounded-xs text-muted-foreground-subtle hover:bg-muted hover:text-foreground"
      >
        <Icon name={icon} size={18} />
      </button>
    )
  }

  if (placement === 'bar') {
    return (
      <button
        {...props}
        className="flex flex-1 flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-[0.2px] text-muted-foreground-subtle transition-colors hover:text-foreground"
      >
        <Icon name={icon} size={20} />
        <span>{t('short')}</span>
      </button>
    )
  }

  return (
    <Button {...props} variant="outline" size="sm">
      <Icon name={icon} size={14} />
      {t('short')}
    </Button>
  )
}
