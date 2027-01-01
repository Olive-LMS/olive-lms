import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { StatusBadge } from '@/components/olive/assignment/status-badge'
import { Breadcrumbs } from '@/components/olive/breadcrumbs'
import { ActivityFeed } from '@/components/olive/activity-feed'
import { CourseJourney } from '@/components/olive/course/course-journey'
import { RightRailCard } from '@/components/olive/course/right-rail-card'
import { Badge } from '@/components/ui/badge'
import { gradesHref } from '@/lib/routes'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { getCourseDetail } from '@/server/queries/course-detail'
import { getInstitutionSettings } from '@/server/queries/institution'

/**
 * The four course sections the design tabs between. None of the four are
 * built as ARIA tabs (`role="tablist"`/`role="tab"`): "Grade book" is a page
 * navigation, not a panel switch — it leaves this screen for this course's
 * grade book — and a tab whose activation navigates away rather than swapping a panel in
 * place is not what the tab pattern is for, regardless of whether the other
 * three have anywhere to go. "Syllabus" and "Resources" have no screen built
 * yet, the same "present but wired to nothing" placeholder `dashboard/
 * page.tsx`'s own Filters button already uses, rather than leaving the row
 * three items short of the design. "Overview" is marked current rather than
 * linked: it names the page already on screen, so it renders the same way
 * the last, non-linked crumb in `Breadcrumbs` does.
 */
const courseTabs = (courseId: string) =>
  [
    { name: 'overview', href: undefined },
    { name: 'syllabus', href: undefined },
    { name: 'gradeBook', href: gradesHref(courseId) },
    { name: 'resources', href: undefined },
  ] as const

const TAB_CLASS = 'rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap'

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ course: string }>
}) {
  const user = await requireUser()
  const t = await getTranslations('course')
  const common = await getTranslations('common')
  const { course } = await params
  const { timeZone } = await getInstitutionSettings(user.orgId)
  const view = await getCourseDetail(user.id, course, requestNow(), timeZone)
  if (!view) notFound()

  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[{ label: t('courseList'), href: '/courses' }, { label: view.name }]}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{view.name}</h1>
        <Badge variant="grey">{view.code}</Badge>
      </div>

      <nav
        aria-label={t('sections.label')}
        className="mb-5 flex w-fit max-w-full flex-wrap items-center gap-1 rounded-lg bg-muted p-1"
      >
        {courseTabs(view.id).map((tab) =>
          tab.href ? (
            <Link
              key={tab.name}
              href={tab.href}
              className={`${TAB_CLASS} text-muted-foreground-subtle`}
            >
              {t(`sections.${tab.name}`)}
            </Link>
          ) : (
            <span
              key={tab.name}
              aria-current={tab.name === 'overview' ? 'page' : undefined}
              className={`${TAB_CLASS} ${
                tab.name === 'overview'
                  ? 'bg-card text-foreground shadow-pop'
                  : 'text-muted-foreground-subtle'
              }`}
            >
              {t(`sections.${tab.name}`)}
            </span>
          ),
        )}
      </nav>

      <div className="grid grid-cols-1 items-start gap-[18px] lg:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)]">
        {/* `.journey-card`'s radius is `var(--r-xl)` in the design's own
            token scale (20px) — this app's re-derived ladder names that
            same 20px `rounded-lg`, not `rounded-xl` (24px, one step past
            it). Padding is 24px top, 28px left/right, 28px bottom, not
            uniform. */}
        <div className="rounded-lg bg-card px-7 pt-6 pb-7 shadow-card-lg">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold text-foreground">{t('journey.title')}</h2>
            <span className="text-[11px] font-semibold text-muted-foreground-subtle">
              {view.grade
                ? t.rich('standingWithGrade', {
                    progress: view.progress / 100,
                    letter: view.grade.letter,
                    b: (letter) => (
                      <b dir="auto" className="text-foreground">
                        {letter}
                      </b>
                    ),
                  })
                : t('standing', { progress: view.progress / 100 })}
            </span>
          </div>
          <CourseJourney units={view.units} courseId={view.id} />
        </div>

        <div>
          {view.assignments.length > 0 && (
            <RightRailCard title={t('assignments')}>
              <ul role="list" className="flex flex-col gap-1.5">
                {view.assignments.map((assignment) => (
                  <li key={assignment.itemId}>
                    <Link
                      href={assignment.href}
                      className="flex items-center justify-between gap-2.5 rounded-sm bg-muted px-3 py-2.5 hover:bg-border"
                    >
                      <span className="min-w-0 text-foreground">
                        <span className="block text-xs font-semibold">{assignment.name}</span>
                        <span className="block text-[10px]">
                          {t('due', { date: new Date(assignment.dueAt) })}
                        </span>
                      </span>
                      <StatusBadge status={assignment.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            </RightRailCard>
          )}

          <RightRailCard title={t('teamwork')}>
            <ul role="list" className="flex flex-col gap-1.5">
              {view.teamwork.map((item) => (
                // `.rr-item`'s radius is a literal 12px, not a --r-* token —
                // this app's ladder names that `rounded-sm`, not `rounded-lg`
                // (20px).
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2.5 rounded-sm bg-muted px-3 py-2.5"
                >
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-foreground">{item.body}</span>
                    <span className="block text-[10px] text-muted-foreground-subtle">
                      {common('ago', item.ago)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </RightRailCard>

          <RightRailCard title={t('updates')}>
            <ActivityFeed items={view.updates} />
          </RightRailCard>
        </div>
      </div>
    </>
  )
}
