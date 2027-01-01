import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'

export type Crumb = { label: string; href?: string }

/**
 * A single trail of crumbs, flat rather than a `<ol>`/`<li>` list: the design
 * renders it as one row of alternating links and a dot separator, and there
 * is no reason to carry list semantics for two or three items that are never
 * reordered or filtered. The last crumb is the current page — it gets
 * `aria-current="page"` whether or not it was given an `href`, and a crumb
 * with no `href` renders as plain text rather than a dead link.
 */
export function Breadcrumbs({ items, className }: { items: readonly Crumb[]; className?: string }) {
  const t = useTranslations('common')
  return (
    <nav
      aria-label={t('breadcrumb')}
      className={cn('flex items-center gap-2 text-xs font-semibold', className)}
    >
      {items.map((item, index) => {
        const isLast = index === items.length - 1
        return (
          <span key={`${item.label}-${index}`} className="flex items-center gap-2">
            {index > 0 && (
              <span
                aria-hidden="true"
                data-sep
                className="size-[3px] shrink-0 rounded-full bg-border"
              />
            )}
            {item.href ? (
              <Link
                href={item.href}
                aria-current={isLast ? 'page' : undefined}
                // The design colours crumb links brand green (var(--olive)).
                // --olive itself is only 2.50:1 on white and reserved for
                // fills and accents that carry no text (see theme.css); this
                // is the same text-safe green mobile-nav.tsx already uses for
                // its active item, 6.56:1 on --card.
                className="text-primary-strong hover:underline"
              >
                {item.label}
              </Link>
            ) : (
              <span aria-current={isLast ? 'page' : undefined} className="text-foreground">
                {item.label}
              </span>
            )}
          </span>
        )
      })}
    </nav>
  )
}
