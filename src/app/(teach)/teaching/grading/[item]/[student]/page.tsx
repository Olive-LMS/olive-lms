import { notFound } from 'next/navigation'
import { Attempts } from '@/components/olive/assignment/attempts'
import { Breadcrumbs } from '@/components/olive/breadcrumbs'
import { MarkSheet } from '@/components/olive/teaching/mark-sheet'
import { teachingHref } from '@/lib/routes'
import { requireRole } from '@/server/auth/current-user'
import { getAttempts } from '@/server/queries/assignment'
import { getMarkbook } from '@/server/queries/teaching'
import { taughtCourses } from '@/server/queries/taught-courses'
import { chosenCourse } from '@/server/teaching/access'

/** One student's work for one assignment, and a place to mark it. */
export default async function StudentWorkPage({
  params,
  searchParams,
}: {
  params: Promise<{ item: string; student: string }>
  searchParams: Promise<{ course?: string }>
}) {
  const user = await requireRole('educator', 'admin')
  const [ids, query] = await Promise.all([params, searchParams])
  const course = chosenCourse(await taughtCourses(user), query.course)
  if (!course) notFound()
  const { items, students } = await getMarkbook(course)
  const item = items.find((i) => i.id === ids.item)
  const student = students.find((s) => s.userId === ids.student)
  if (!item || !student) notFound()
  const attempts = await getAttempts(item, student.userId)

  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[
          { label: course.name, href: teachingHref('grading', course.id) },
          { label: item.name, href: teachingHref('grading', course.id, item.id) },
          { label: student.name },
        ]}
      />
      <h1 className="mb-5 text-[22px] font-extrabold tracking-tight">{student.name}</h1>
      <section className="mb-4 rounded-lg bg-card p-5 shadow-card-lg">
        <h2 className="mb-3 text-[15px] font-bold text-foreground">Work</h2>
        {attempts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing handed in.</p>
        ) : (
          <Attempts attempts={attempts} />
        )}
      </section>
      <section className="rounded-lg bg-card p-5 shadow-card-lg">
        <h2 className="mb-3 text-[15px] font-bold text-foreground">Mark</h2>
        <MarkSheet
          // Rebuilt when a save changes what is on file, so the boxes show it.
          key={JSON.stringify(student.marks[item.id])}
          courseId={course.id}
          item={item}
          students={[student]}
        />
      </section>
    </>
  )
}
