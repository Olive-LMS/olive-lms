import { getTranslations } from 'next-intl/server'
import { CourseListRow } from '@/components/olive/course/course-list-row'
import { NoCourses } from '@/components/olive/no-courses'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { getCourseList } from '@/server/queries/course-list'
import { getInstitutionSettings } from '@/server/queries/institution'

/**
 * Every course the learner is enrolled in, one expandable row apiece.
 *
 * Filtering is real, not a placeholder: each `TabsTrigger` names a course
 * code and each course renders inside the matching `TabsContent`, so Radix's
 * own (uncontrolled) tab state does the filtering — nothing here reaches for
 * `useState` of its own, which is what lets this stay a server component
 * that awaits `getCourseList` directly rather than a client component that
 * re-fetches or receives the view as a prop. The header count is the total
 * enrolled count, not the filtered one: `TabsContent` renders in an isolated
 * subtree Radix mounts and unmounts on selection, and the count sits outside
 * that subtree entirely, so it has no way to see which tab is active without
 * its own client state — which would cost turning this whole page into a
 * client component to save a number that reads the same at the page's own
 * default, "All courses".
 *
 * `<h2 className="sr-only">` exists only so the heading order stays valid:
 * `AccordionHeader` (inside `CourseListRow`, by way of `src/components/ui/
 * accordion.tsx`) renders an actual `<h3>` around every trigger, unconditionally
 * — Radix's own implementation, not a prop this page or `CourseListRow` can
 * turn off. Left with nothing between it and this page's one `<h1>`, that h3
 * would jump two levels and fail axe's heading-order rule the same way an
 * unset `CardTitle` level would on the weekly dashboard. The label is real
 * heading text, just not text this design shows — sighted users already see
 * "My course list" and the filter row right above the same rows.
 */
export default async function CoursesPage() {
  const user = await requireUser()
  const t = await getTranslations('courses')
  const { timeZone } = await getInstitutionSettings(user.orgId)
  const view = await getCourseList(user.id, requestNow(), timeZone)
  const count = view.courses.length

  return (
    <>
      <div className="mb-[18px] flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{t('title')}</h1>
        <span className="text-xs font-semibold text-muted-foreground-subtle">
          {view.termName ? t('countInTerm', { count, term: view.termName }) : t('count', { count })}
        </span>
      </div>
      {count === 0 ? (
        <NoCourses>{t('empty')}</NoCourses>
      ) : (
        <Tabs defaultValue="all">
          <TabsList aria-label={t('filter')} className="mb-5 flex-wrap">
            <TabsTrigger value="all">{t('all')}</TabsTrigger>
            {view.courses.map((course) => (
              <TabsTrigger key={course.id} value={course.id}>
                {course.code}
              </TabsTrigger>
            ))}
          </TabsList>

          <h2 className="sr-only">{t('list')}</h2>

          <TabsContent value="all" className="mt-0 flex flex-col gap-2">
            {view.courses.map((course) => (
              <CourseListRow key={course.id} course={course} />
            ))}
          </TabsContent>
          {view.courses.map((course) => (
            <TabsContent key={course.id} value={course.id} className="mt-0 flex flex-col gap-2">
              <CourseListRow course={course} />
            </TabsContent>
          ))}
        </Tabs>
      )}
    </>
  )
}
