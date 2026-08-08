'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Icon } from '@/components/olive/icon'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import type { ContinueView } from '@/server/queries/dashboard'

/**
 * The dismissible "pick up where you left off" bar pinned above the
 * dashboard. It owns the dismissed flag itself, which is the one piece of
 * state the dashboard screen needs — everything else on the page is server
 * rendered from `getDashboard`.
 *
 * Fixed at `left-[calc(var(--sidebar-w)+1rem)] right-4 bottom-4` at and
 * above `md`, the same inset the rail's own width leaves. Below `md` there
 * is no rail, so it moves to `left-4`; and `MobileNav` occupies the
 * viewport's bottom 64px there, so `bottom-20` (80px: the bar's height plus
 * the same 16px gap used everywhere else) keeps the strip clear of it
 * rather than stacking on top of it — the same clearance `fab.tsx` already
 * gives the bar for the quick-add button.
 */
export function ContinueStrip({ lesson }: { lesson: ContinueView }) {
  const [dismissed, setDismissed] = useState(false)
  if (dismissed) return null

  return (
    <div
      role="region"
      aria-label="Continue learning"
      className={cn(
        'fixed z-20 flex items-center gap-3 rounded-2xl bg-card px-4 py-2.5',
        'shadow-[0_8px_32px_rgba(17,24,40,0.12),0_0_0_1px_var(--border)]',
        'left-4 right-4 bottom-20 md:bottom-4 md:left-[calc(var(--sidebar-w)+1rem)]',
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-bold text-foreground">{lesson.courseName}</p>
        <p className="truncate text-xs text-muted-foreground-subtle">{lesson.lessonTitle}</p>
        <p className="text-[10px] font-semibold text-muted-foreground-subtle">{lesson.lessonLabel}</p>
      </div>
      <div className="hidden items-center gap-2 sm:flex">
        <Progress
          value={lesson.progress}
          aria-label={`Course progress ${lesson.progress}%`}
          className="h-1 w-24"
        />
        {/* Progress already carries the accessible name above; this is a
            decorative duplicate of the same number, the same pattern
            app-header.tsx uses for its badge counts. */}
        <span aria-hidden="true" className="text-xs font-bold text-primary-strong">
          {lesson.progress}%
        </span>
      </div>
      <Button asChild variant="olive" size="sm">
        <Link href={lesson.href}>Continue</Link>
      </Button>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => setDismissed(true)}
        className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground-subtle hover:bg-muted"
      >
        <Icon name="x" size={14} aria-hidden />
      </button>
    </div>
  )
}
