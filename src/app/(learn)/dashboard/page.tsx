import Link from 'next/link'
import { ActivityFeed } from '@/components/olive/activity-feed'
import { ContinueStrip } from '@/components/olive/dashboard/continue-strip'
import { LessonCard } from '@/components/olive/dashboard/lesson-card'
import { Icon } from '@/components/olive/icon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { getDashboard } from '@/server/queries/dashboard'

/**
 * The learner's weekly overview: what's scheduled this week, grouped by
 * unit, plus recent activity. `getDashboard` already returns a view model —
 * every label here is a field the query computed, not something this page
 * derives itself.
 *
 * A completed lesson recedes (`LessonCard`'s `receded` variant) rather than
 * competing for attention with what is still ahead — that rule is this
 * page's own judgement call, not something the source design specifies, so
 * it lives here rather than inside `LessonCard` itself.
 */
export default async function DashboardPage() {
  const user = await requireUser()
  const view = await getDashboard(user.id, requestNow())

  return (
    <>
      <div className="mb-[18px] flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="mb-1 text-[10px] font-bold uppercase tracking-[1.8px] text-muted-foreground-subtle">
            {view.weekLabel}
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Weekly Overview
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {/* Filtering isn't built yet: present in the layout, wired to
              nothing, rather than left out of the header entirely. */}
          <Button variant="default" size="sm">
            <Icon name="filters" size={14} aria-hidden />
            Filters
          </Button>
          <Button asChild variant="default" size="sm">
            <Link href="/planner">
              <Icon name="calendar" size={14} aria-hidden />
              Planner
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-[18px] lg:grid-cols-[1.05fr_1.05fr_1fr]">
        {view.columns.length === 0 && (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle level={2}>Nothing scheduled this week</CardTitle>
            </CardHeader>
            <p className="text-sm text-muted-foreground">
              Lessons from your courses show up here in the week they’re scheduled.
            </p>
          </Card>
        )}
        {view.columns.map((column) => (
          <Card key={column.unitId}>
            <CardHeader>
              <CardTitle level={2} className="truncate">
                {column.unitTitle}
              </CardTitle>
              <Badge variant="grey" className="shrink-0">
                {column.courseCode}
              </Badge>
            </CardHeader>
            <div className="flex flex-col gap-2.5">
              {column.lessons.map((lesson) => (
                <LessonCard
                  key={lesson.id}
                  lesson={lesson}
                  variant={lesson.status === 'complete' ? 'receded' : 'default'}
                />
              ))}
            </div>
            <div className="mt-3 flex justify-center">
              <Button asChild variant="mint" size="sm">
                <Link href={column.moreHref}>More lessons</Link>
              </Button>
            </div>
          </Card>
        ))}

        <Card>
          <CardHeader>
            <CardTitle level={2}>Updates</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/notifications">See all</Link>
            </Button>
          </CardHeader>
          <ActivityFeed items={view.activity} />
          <div className="mt-3 flex justify-center">
            <Button asChild variant="mint" size="sm">
              <Link href="/notifications">More activity</Link>
            </Button>
          </div>
        </Card>
      </div>

      {view.continueLesson && <ContinueStrip lesson={view.continueLesson} />}
    </>
  )
}
