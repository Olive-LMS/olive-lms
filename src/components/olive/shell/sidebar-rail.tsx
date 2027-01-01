'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import { Icon } from '@/components/olive/icon'
import { ThemeToggle } from '@/components/olive/theme-toggle'
import { signOut } from '@/server/auth/actions'
import { activeNavId, type NavItem } from './nav-config'

/**
 * The 88px navigation rail.
 *
 * The active item renders a `--card` tab that overhangs the rail's right edge
 * by 16px, so it reads as punched out of the canvas's rounded corner. White
 * in the light theme, and `.dark`'s own card colour in the dark one — the
 * label above it takes `--card-foreground` for that reason. Two things
 * make that fragile and both are load-bearing: the overhang dies under any
 * `overflow-hidden` ancestor, and the tab's `z-index: -10` only paints behind
 * the icon and label because of where it resolves. The `aside` below is the
 * nearest ancestor that actually forms a stacking context — `position:
 * sticky` does that unconditionally, and its own `z-5` is what lets the whole
 * rail paint above the adjoining content canvas, which is what makes the
 * overhang visible at all. Inside that one context, CSS's paint order still
 * puts a negative z-index behind ordinary in-flow content, so the tab stays
 * behind the icon and label. Giving the link, or anything between it and this
 * `aside`, its own `transform`, `filter`, sub-1 `opacity`, `will-change`, or
 * explicit `z-index` alongside `position` would open a second stacking
 * context in between the two elements this reasoning depends on, and needs to
 * be checked against it rather than assumed harmless.
 */
export function SidebarRail({ nav }: { nav: readonly NavItem[] }) {
  const t = useTranslations('shell')
  const pathname = usePathname()
  const active = activeNavId(nav, pathname)

  return (
    <aside className="sticky top-0 z-5 col-start-1 row-span-2 flex h-screen w-[var(--sidebar-w)] flex-col items-center bg-card pt-4 pb-3.5">
      <Link
        href="/"
        aria-label={t('home')}
        className="mb-4.5 grid h-9 place-items-center rounded-xs"
      >
        {/* Decorative here: the link's own label already names the destination. */}
        <Image src="/olive-logo.svg" alt="" width={68} height={25} priority />
      </Link>

      <nav
        aria-label={t('landmarks.primary')}
        className="relative flex w-full flex-1 flex-col items-center gap-0.5 pt-1.5"
      >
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
                // resolves inside the aside's own stacking context (formed by
                // its `sticky` + `z-5`, see the comment above) and paints
                // behind the icon and label there.
                'before:absolute before:top-0.5 before:bottom-0.5 before:left-1.5 before:-right-4',
                'before:rounded-l-[14px] before:bg-card before:shadow-card before:-z-10 before:content-[""]',
                // The active label is `--card-foreground`, not the design's
                // own `--accent-navy`. The two are near-identical dark inks
                // in the light theme, but only one of them moves with the
                // surface underneath it: this label sits on the tab's
                // `bg-card`, and `.dark` takes `--card` to `#171A21` while
                // `--accent-navy` (`#011948`) stays put — navy on that
                // measures 1.02:1, an active nav label that is simply not
                // there in dark mode. `--card-foreground` is the token for
                // text on this exact surface and carries its own dark value,
                // which is the same rule every other colour in this codebase
                // already follows: a semantic token `.dark` redefines, or a
                // brand-fixed pair whose contrast is self-contained. Raw
                // `--accent-navy` is neither.
                isActive
                  ? 'text-card-foreground before:opacity-100'
                  : 'text-muted-foreground-subtle before:opacity-0 hover:text-foreground',
              )}
            >
              <span
                className={cn(
                  'grid size-5.5 place-items-center',
                  // The active state is carried four separate ways here —
                  // this overhanging tab, the label's own colour shift to
                  // --card-foreground, aria-current, and this icon colour —
                  // so the icon is not the sole indicator of the active state
                  // and WCAG 1.4.11's non-text contrast threshold does not
                  // apply to it. --accent-yellow is 1.55:1 on --card; that is
                  // intentional, not a bug.
                  isActive && 'text-accent-yellow',
                )}
              >
                <Icon name={item.icon} size={20} aria-hidden />
              </span>
              <span>{t(`nav.${item.id}`)}</span>
            </Link>
          )
        })}
      </nav>

      <ThemeToggle placement="rail" />

      <form action={signOut}>
        <button
          type="submit"
          aria-label={t('signOut')}
          className="grid size-9 place-items-center rounded-xs text-muted-foreground-subtle hover:bg-muted hover:text-foreground"
        >
          <Icon name="logout" size={18} aria-hidden />
        </button>
      </form>
    </aside>
  )
}
