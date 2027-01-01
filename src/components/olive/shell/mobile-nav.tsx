'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import { Icon } from '@/components/olive/icon'
import { ThemeToggle } from '@/components/olive/theme-toggle'
import { activeNavId, mobileNav, type NavItem } from './nav-config'

/**
 * The 64px compact bottom bar that replaces the rail below 768px.
 *
 * The rail and this bar must never both be on screen — two navigation
 * landmarks offering the same destinations is a screen-reader trap, not a
 * cosmetic one — so this is `md:hidden` at exactly the breakpoint the rail's
 * wrapper switches on (`hidden md:contents` in `app-shell.tsx`). Its
 * accessible name, "Primary, compact", is deliberately distinct from the
 * rail's "Primary" so assistive technology never sees two identically-named
 * landmarks, even though only one is ever actually visible.
 *
 * The active item's colour is `text-primary-strong`, not the rail's yellow
 * icon treatment: the rail's yellow reads at only 1.55:1 and is legible
 * there only because it is one signal among four — an overhanging tab, the
 * label's own shift to `--card-foreground`, `aria-current`, and the icon
 * colour. This bar has neither the tab nor a label colour that changes, so
 * the same yellow here would be a near-invisible 1.55:1 with nothing else
 * picking up the slack. `text-primary-strong` measures 6.56:1 on `--card`.
 */
export function MobileNav({ nav }: { nav: readonly NavItem[] }) {
  const t = useTranslations('shell')
  const pathname = usePathname()
  const active = activeNavId(nav, pathname)
  const items = mobileNav(nav)

  return (
    <nav
      aria-label={t('landmarks.compact')}
      className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-stretch border-t border-border bg-card md:hidden"
    >
      {items.map((item) => {
        const isActive = item.id === active
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex flex-1 flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-[0.2px] transition-colors',
              isActive
                ? 'text-primary-strong'
                : 'text-muted-foreground-subtle hover:text-foreground',
            )}
          >
            <Icon name={item.icon} size={20} aria-hidden />
            <span>{t(`nav.${item.id}`)}</span>
          </Link>
        )
      })}
      <ThemeToggle placement="bar" />
    </nav>
  )
}
