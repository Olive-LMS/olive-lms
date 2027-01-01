import { ActionButton } from '@/components/olive/form/action-button'
import { ActionForm } from '@/components/olive/form/action-form'
import { Disclosure } from '@/components/olive/form/disclosure'
import { CourseFields } from '@/components/olive/teaching/course-fields'
import { CourseHeader, NothingToTeach } from '@/components/olive/teaching/course-header'
import { Outline } from '@/components/olive/teaching/outline'
import { requireRole } from '@/server/auth/current-user'
import { getOutline, getTerms } from '@/server/queries/teaching'
import { getInstitutionSettings } from '@/server/queries/institution'
import { taughtCourses } from '@/server/queries/taught-courses'
import { chosenCourse } from '@/server/teaching/access'
import { publishCourse, unpublishCourse, updateCourse } from '@/server/teaching/course-actions'

export default async function ContentPage({
  searchParams,
}: {
  searchParams: Promise<{ course?: string }>
}) {
  const user = await requireRole('educator', 'admin')
  const params = await searchParams
  const taught = await taughtCourses(user)
  const course = chosenCourse(taught, params.course)
  if (!course) return <NothingToTeach title="Content" />
  const { timeZone } = await getInstitutionSettings(user.orgId)
  const [units, terms] = await Promise.all([getOutline(course.id, timeZone), getTerms(user.orgId)])
  const isPublished = course.publishedAt !== null

  return (
    <>
      <CourseHeader screen="content" title="Content" course={course} taught={taught} />
      <section
        aria-label="Course"
        className="mb-4 flex flex-col gap-3 rounded-lg bg-card p-5 shadow-card-lg"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {isPublished
              ? 'Students in this course can see it.'
              : 'Only the people teaching this course can see it.'}
          </p>
          <ActionButton
            action={isPublished ? unpublishCourse : publishCourse}
            values={{ courseId: course.id }}
            variant={isPublished ? 'default' : 'olive'}
          >
            {isPublished ? 'Return to draft' : 'Publish'}
          </ActionButton>
        </div>
        <Disclosure label="Edit course details">
          <ActionForm
            // A course's own form, so switching course does not leave the last one's text in it.
            key={course.id}
            action={updateCourse}
            hidden={{ courseId: course.id }}
            submitLabel="Save details"
          >
            <CourseFields terms={terms} course={course} />
          </ActionForm>
        </Disclosure>
      </section>
      <Outline key={course.id} courseId={course.id} units={units} timeZone={timeZone} />
    </>
  )
}
