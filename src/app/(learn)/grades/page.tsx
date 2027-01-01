import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { Accordion } from '@/components/ui/accordion'
import { GradeWeek, gradeWeekAccordionValue } from '@/components/olive/grades/grade-week'
import { ProgressChain } from '@/components/olive/grades/progress-chain'
import { NoCourses } from '@/components/olive/no-courses'
import { ScoreRing } from '@/components/olive/grades/score-ring'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { defaultGradebookCourseId, getGradebook } from '@/server/queries/gradebook'
import { getInstitutionSettings } from '@/server/queries/institution'

const TAB_CLASS = 'rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap'

/**
 * The source design reaches this screen through lesson breadcrumbs and
 * titles it with a lesson pill ("Lesson 5", "Introduction to Psychology")
 * while showing course-level data throughout — see `getGradebook`'s own
 * comment in `src/server/queries/gradebook.ts`. Neither is reproduced here:
 * both describe a lesson scoping this screen does not have, and nothing
 * `GradebookView` returns names a lesson at all. The course tab strip below
 * has no counterpart in the design's own single-course mock either, but
 * `GradebookView.tabs` exists for exactly this purpose — reusing the same
 * pill-nav treatment `CourseDetailPage`'s own section tabs already carry.
 *
 * The sole `<h2 className="sr-only">` below exists for the same reason
 * `CoursesPage`'s own identical comment already gives: `AccordionHeader`
 * (inside `GradeWeek`, by way of `src/components/ui/accordion.tsx`) renders
 * an actual `<h3>` around every week's trigger, unconditionally — Radix's
 * own implementation, not a prop this page or `GradeWeek` can turn off. Left
 * with nothing between it and this page's one `<h1>`, that h3 jumps two
 * levels and fails axe's heading-order rule.
 */
export default async function GradesPage({
  searchParams,
}: {
  searchParams: Promise<{ course?: string }>
}) {
  const user = await requireUser()
  const t = await getTranslations('grades')
  const { course } = await searchParams
  const courseId = course ?? (await defaultGradebookCourseId(user.id))
  if (!courseId) {
    return (
      <>
        <h1 className="mb-4 text-[22px] font-extrabold tracking-tight">{t('title')}</h1>
        <NoCourses>{t('empty')}</NoCourses>
      </>
    )
  }

  const { timeZone } = await getInstitutionSettings(user.orgId)
  const view = await getGradebook(user.id, courseId, requestNow(), timeZone)
  if (!view) notFound()

  return (
    <>
      <h1 className="mb-4 text-[22px] font-extrabold tracking-tight">{t('title')}</h1>

      <nav
        aria-label={t('courses')}
        className="mb-5 inline-flex w-max items-center gap-1 rounded-full bg-muted p-1"
      >
        {view.tabs.map((tab) =>
          tab.isCurrent ? (
            <span
              key={tab.courseId}
              aria-current="page"
              className={`${TAB_CLASS} bg-card text-foreground shadow-pop`}
            >
              {tab.code}
            </span>
          ) : (
            <Link
              key={tab.courseId}
              href={tab.href}
              className={`${TAB_CLASS} text-muted-foreground-subtle`}
            >
              {tab.code}
            </Link>
          ),
        )}
      </nav>

      {/* `.grade-summary`'s radius is the design's own `var(--r-xl)` (20px on
          its own ladder) — this app's `rounded-lg`, the same re-derivation
          `CourseDetailPage`'s own journey card already carries out for the
          identical token name. Padding (20px 24px) and the grid's 24px gap
          are exact matches on this app's own spacing scale (`py-5 px-6`,
          `gap-6`), needing no arbitrary values. */}
      <div className="mb-6 grid grid-cols-1 items-center gap-6 rounded-lg bg-card px-6 py-5 shadow-card-lg md:grid-cols-[1fr_200px]">
        <div>
          <div className="text-[17px] font-bold tracking-[-0.2px] text-foreground">
            {view.learnerName}
          </div>
          <div className="mt-1 mb-[18px] text-[13px] text-muted-foreground">
            {view.learnerProgram}
          </div>
          <ProgressChain nodes={view.chain} progressPercent={view.progressPercent} />
        </div>
        <div className="flex items-center justify-end gap-3">
          <ScoreRing
            value={t(view.isComplete ? 'status.complete' : 'status.inProgress')}
            label={t('status.label')}
          />
          <ScoreRing value={view.gradeLabel} label={t('grade')} tone="yellow" />
        </div>
      </div>

      <h2 className="sr-only">{t('weeks')}</h2>

      {/* One shared root, not one per week: Radix's roving tabindex — the
          ArrowUp/ArrowDown/Home/End keyboard pattern the ARIA APG accordion
          spec expects — only works across headers that share a root. The
          first and last weeks are named directly by value rather than by
          building a `defaultOpen` per item, since a `value`/`defaultValue`
          array is the only vocabulary a shared root understands. */}
      <Accordion
        type="multiple"
        defaultValue={view.weeks
          .filter((_, index) => index === 0 || index === view.weeks.length - 1)
          .map((week) => gradeWeekAccordionValue(week.weekNumber))}
        className="flex flex-col gap-2.5"
      >
        {view.weeks.map((week) => (
          <GradeWeek key={week.weekNumber} week={week} handInHrefs={view.handInHrefs} />
        ))}
      </Accordion>
    </>
  )
}
