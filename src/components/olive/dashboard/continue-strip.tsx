'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useFormatter, useTranslations } from 'next-intl'
import { Icon } from '@/components/olive/icon'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { durationParts } from '@/lib/format'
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
 *
 * `.continue-strip`'s radius is a literal 14px, not one of the design's own
 * `--r-*` tokens, and 14px has no step on this app's radius ladder (8, 12,
 * 16, 20, 24, 28, 32) — so it is written as an arbitrary value rather than
 * rounded to whichever step is nearest, the same way `fab.tsx` already
 * carries the design's literal 14px for its own button.
 *
 * The 60px trailing pad is what keeps this strip's own controls reachable.
 * `Fab` is fixed at `right-5` and is 48px wide, so it occupies the rightmost
 * 68px of the viewport at every width, and paints above this strip; this
 * strip's own right edge sits 16px in, which leaves the button overlapping
 * its last 52px. Anything inside that overlap is unclickable — `document.
 * elementFromPoint` at the dismiss button's own centre resolves to the
 * quick-add icon, not the button, since `Fab` paints above this strip.
 * Padding the content clear of it (52px of overlap plus the 8px gap used
 * between the strip's other controls) keeps the strip's own controls
 * reachable without moving the strip's box, which stays exactly on the
 * inset the design gives it. Widening the pad rather than restacking the two is deliberate: the
 * quick-add button is reachable from every screen and this strip is dismissible
 * from one, so the strip is the element that yields.
 */
export function ContinueStrip({ lesson }: { lesson: ContinueView }) {
  const common = useTranslations('common')
  const t = useTranslations('dashboard.continue')
  const format = useFormatter()
  const [dismissed, setDismissed] = useState(false)
  if (dismissed) return null

  return (
    <>
      {/* A fixed bar cannot push anything, so the page has to be told to end
          above it. Below `md` the strip sits 80px up (clearing `MobileNav`)
          and stands about 70px tall, which is more than the canvas's own
          bottom padding reserves: without this spacer, the last link on a
          page (e.g. dashboard's "More activity") can sit underneath the
          strip, with `document.elementFromPoint` at that point resolving to
          the strip instead of the link. This spacer restores the clearance, and because it is
          rendered by the strip itself it goes away the moment the strip is
          dismissed. At and above `md` the strip drops to a 16px inset, which
          the canvas's existing padding already clears, so there is nothing to
          reserve. The design solves the same problem the same way, with a
          taller canvas padding while its strip is showing. */}
      <div aria-hidden="true" className="h-20 md:hidden" />

      <div
        role="region"
        aria-label={t('label')}
        className={cn(
          'fixed z-20 flex items-center gap-3 rounded-[14px] bg-card py-2.5 pl-4 pr-[60px]',
          'shadow-strip',
          'left-4 right-4 bottom-20 md:bottom-4 md:left-[calc(var(--sidebar-w)+1rem)]',
        )}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold text-foreground">{lesson.courseName}</p>
          <p className="truncate text-xs text-muted-foreground-subtle">{lesson.lessonTitle}</p>
          <p className="text-[10px] font-semibold text-muted-foreground-subtle">
            {t('lesson', {
              ordinal: lesson.ordinal,
              duration: common('duration', durationParts(lesson.durationSeconds)),
            })}
          </p>
        </div>
        <div className="hidden items-center gap-2 sm:flex">
          {/* `ContinueView.progress` is `deriveLessonProgress` over the one
              lesson this strip resumes — how far into *that lesson* the
              learner is, not how far through the course. Announcing it as
              "Course progress" would tell a screen-reader user the course
              was 35% done while `LessonCard` calls the same number "Lesson
              35% complete" on the same page. The name below
              is `LessonCard`'s, word for word, because it is the same
              quantity and there is no reason for two phrasings of it. */}
          <Progress
            value={lesson.progress}
            aria-label={t('progress', { progress: lesson.progress / 100 })}
            className="h-1 w-24"
          />
          {/* Progress already carries the accessible name above; this is a
            decorative duplicate of the same number, the same pattern
            app-header.tsx uses for its badge counts. */}
          <span aria-hidden="true" className="text-xs font-bold text-primary-strong">
            {format.number(lesson.progress / 100, { style: 'percent' })}
          </span>
        </div>
        <Button asChild variant="olive" size="sm">
          <Link href={lesson.href}>{t('open')}</Link>
        </Button>
        <button
          type="button"
          aria-label={t('dismiss')}
          onClick={() => setDismissed(true)}
          className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground-subtle hover:bg-muted"
        >
          <Icon name="x" size={14} aria-hidden />
        </button>
      </div>
    </>
  )
}
