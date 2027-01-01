import { notFound } from 'next/navigation'
import { Breadcrumbs } from '@/components/olive/breadcrumbs'
import { MaterialEditor } from '@/components/olive/teaching/material-editor'
import { getEnv } from '@/lib/env'
import { teachingHref } from '@/lib/routes'
import { requireRole } from '@/server/auth/current-user'
import { getMaterial } from '@/server/queries/teaching'
import { taughtCourses } from '@/server/queries/taught-courses'
import { chosenCourse } from '@/server/teaching/access'

export default async function MaterialPage({
  params,
  searchParams,
}: {
  params: Promise<{ lesson: string }>
  searchParams: Promise<{ course?: string }>
}) {
  const user = await requireRole('educator', 'admin')
  const [{ lesson }, query] = await Promise.all([params, searchParams])
  const course = chosenCourse(await taughtCourses(user), query.course)
  const material = course && (await getMaterial(course.id, lesson))
  if (!material) notFound()

  const contentHref = teachingHref('content', course.id)
  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[
          { label: course.name, href: contentHref },
          { label: material.unitTitle, href: contentHref },
          { label: material.title },
        ]}
      />
      <h1 className="mb-5 text-[22px] font-extrabold tracking-tight">{material.title}</h1>
      <MaterialEditor courseId={course.id} material={material} maxMb={getEnv().UPLOAD_MAX_MB} />
    </>
  )
}
