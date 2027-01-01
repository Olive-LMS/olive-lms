import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Icon } from '@/components/olive/icon'
import { cn } from '@/lib/utils'
import type { ActivityRowView } from '@/server/queries/dashboard'

export function ActivityFeed({
  items,
  className,
}: {
  items: readonly ActivityRowView[]
  className?: string
}) {
  const t = useTranslations('common')
  return (
    <div className={cn('relative', className)}>
      <ul role="list" className="flex flex-col gap-2">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              className={cn(
                // No focus-visible classes here: Tailwind's utilities layer
                // resolves after this project's `@layer base` rule, so any
                // `focus-visible:outline-*` utility here would beat the
                // global rule in globals.css rather than losing to it. That
                // global rule already paints an opaque, AA-passing ring
                // (--primary, ~4.6:1) on every focusable element — the same
                // reason app-header.tsx and sidebar-rail.tsx declare none of
                // their own. --ring itself is translucent (1.31:1 on --card)
                // and is only ever meant to decorate the ring the global
                // rule already draws, not stand in for it.
                'grid grid-cols-[56px_1fr_20px] items-start gap-2.5 rounded-sm bg-card px-3.5 py-2.5',
                'shadow-[0_0_0_1px_var(--border)] transition-transform hover:-translate-y-px',
              )}
            >
              <span className="text-[10px] font-semibold leading-tight tracking-wide text-muted-foreground-subtle">
                {t('ago', item.ago)}
              </span>
              <span className="text-xs font-medium leading-relaxed text-foreground">
                {item.body}
              </span>
              <Icon name="caret-right" size={12} className="text-accent-blue" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {/*
        The design fades its last two rows to suggest more below. Fading text
        is the problem: --foreground at .45 opacity measures 2.84:1 and at .25
        measures 1.70:1, against AA's 4.5:1. The gradient lives under the list
        instead, so it never overlaps a glyph.
      */}
      <div
        data-fade
        aria-hidden="true"
        className="pointer-events-none h-6 bg-linear-to-b from-transparent to-card"
      />
    </div>
  )
}
