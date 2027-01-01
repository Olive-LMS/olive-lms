import Link from 'next/link'
import { ActionForm } from '@/components/olive/form/action-form'
import { CourseFields } from '@/components/olive/teaching/course-fields'
import { PublishedBadge } from '@/components/olive/teaching/course-header'
import { teachingHref } from '@/lib/routes'
import { requireRole } from '@/server/auth/current-user'
import { taughtCourses } from '@/server/queries/taught-courses'
import { getTeachingOverview, getTerms } from '@/server/queries/teaching'
import { createCourse } from '@/server/teaching/course-actions'

const SCREENS = [
  { screen: 'content', label: 'Content' },
  { screen: 'roster', label: 'Roster' },
  { screen: 'grading', label: 'Grading' },
] as const

const counted = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`

export default async function TeachingPage() {
  const user = await requireRole('educator', 'admin')
  const [courses, terms] = await Promise.all([
    taughtCourses(user).then(getTeachingOverview),
    getTerms(user.orgId),
  ])

  return (
    <>
      <h1 className="mb-4 text-[22px] font-extrabold tracking-tight">Teaching</h1>
      {courses.length === 0 ? (
        <p className="text-sm text-muted-foreground">You aren’t teaching any courses yet.</p>
      ) : (
        <ul role="list" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => (
            <li key={course.id} className="rounded-lg bg-card p-5 shadow-card-lg">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-[15px] font-bold text-foreground">{course.name}</h2>
                <PublishedBadge isPublished={course.isPublished} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {course.code} · {course.termName}
              </p>
              <p className="mt-3 text-xs font-semibold text-foreground">
                {counted(course.units, 'unit')} · {counted(course.students, 'student')}
              </p>
              <div className="mt-3 flex flex-wrap gap-4">
                {SCREENS.map(({ screen, label }) => (
                  <Link
                    key={screen}
                    href={teachingHref(screen, course.id)}
                    className="text-xs font-bold text-primary-strong underline"
                  >
                    {label}
                    <span className="sr-only"> for {course.code}</span>
                  </Link>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-6 rounded-lg bg-card p-5 shadow-card-lg">
        <h2 className="text-[15px] font-bold text-foreground">Create a course</h2>
        {terms.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">
            A course belongs to a term, and there are none yet.{' '}
            {user.role === 'admin' ? (
              <Link href="/admin/catalog" className="font-bold text-primary-strong underline">
                Add the first term
              </Link>
            ) : (
              'Ask an administrator to add one.'
            )}
          </p>
        ) : (
          <>
            <p className="mt-1 mb-4 text-xs text-muted-foreground">
              It starts as a draft. Students see it once you publish it.
            </p>
            <ActionForm action={createCourse} submitLabel="Create course">
              <CourseFields terms={terms} />
            </ActionForm>
          </>
        )}
      </section>
    </>
  )
}
