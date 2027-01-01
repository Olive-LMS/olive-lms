'use client'

import { useTranslations } from 'next-intl'
import { Icon } from '@/components/olive/icon'
import { toast } from '@/components/ui/sonner'

/**
 * The floating quick-add button. Fixed at `bottom-[84px]` below 768px so it
 * clears the 64px `MobileNav` bar; `md:bottom-5` at and above that
 * breakpoint, where the bar is hidden and the rail takes over instead.
 */
export function Fab() {
  const t = useTranslations('shell.quickAdd')
  return (
    <button
      type="button"
      aria-label={t('label')}
      onClick={() => toast(t('pick'))}
      className="fixed right-5 bottom-[84px] z-30 grid size-12 place-items-center rounded-[14px] bg-primary text-primary-foreground shadow-fab transition-transform hover:-translate-y-0.5 hover:rotate-90 md:bottom-5"
    >
      <Icon name="plus" size={22} aria-hidden />
    </button>
  )
}
