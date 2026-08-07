'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { Icon } from '@/components/olive/icon'
import { activeNavId, type NavItem } from './nav-config'

/**
 * The 88px navigation rail.
 *
 * The active item renders a white tab that overhangs the rail's right edge by
 * 16px, so it reads as punched out of the canvas's rounded corner. Two things
 * make that fragile and both are load-bearing: the overhang dies under any
 * `overflow-hidden` ancestor, and the tab sits at `z-index: -1` so it must not
 * be inside an element that establishes a stacking context of its own.
 */
export function SidebarRail({ nav }: { nav: readonly NavItem[] }) {
  const pathname = usePathname()
  const active = activeNavId(nav, pathname)

  return (
    <aside
      className="sticky top-0 z-5 col-start-1 row-span-2 flex h-screen w-[var(--sidebar-w)] flex-col items-center bg-card pt-4 pb-3.5"
    >
      <Link
        href="/dashboard"
        aria-label="Olive home"
        className="mb-4.5 grid size-9 place-items-center rounded-xs text-primary"
      >
        <Icon name="leaf" size={26} aria-hidden />
      </Link>

      <nav aria-label="Primary" className="relative flex w-full flex-1 flex-col items-center gap-0.5 pt-1.5">
        {nav.map((item) => {
          const isActive = item.id === active
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'relative flex w-full flex-col items-center gap-1.5 py-2.5 text-[10px] font-semibold tracking-[0.2px] transition-colors',
                // The overhanging tab. `-right-4` is the 16px overhang; -z-10
                // puts it behind the icon and label without a stacking context.
                'before:absolute before:top-0.5 before:bottom-0.5 before:left-1.5 before:-right-4',
                'before:rounded-l-[14px] before:bg-card before:shadow-card before:-z-10 before:content-[""]',
                isActive
                  ? 'text-accent-navy before:opacity-100'
                  : 'text-muted-foreground-subtle before:opacity-0 hover:text-foreground',
              )}
            >
              <span
                className={cn(
                  'grid size-5.5 place-items-center',
                  // The active state is carried four separate ways here —
                  // this overhanging tab, the navy label colour, aria-current,
                  // and this icon colour — so the icon is not the sole
                  // indicator of the active state and WCAG 1.4.11's non-text
                  // contrast threshold does not apply to it. --accent-yellow
                  // is 1.66:1 on --card; that is intentional, not a bug.
                  isActive && 'text-accent-yellow',
                )}
              >
                <Icon name={item.icon} size={20} aria-hidden />
              </span>
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>

      <button
        type="button"
        aria-label="Sign out"
        className="grid size-9 place-items-center rounded-xs text-muted-foreground-subtle hover:bg-muted hover:text-foreground"
      >
        <Icon name="logout" size={18} aria-hidden />
      </button>
    </aside>
  )
}
