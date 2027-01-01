import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AssignmentSettings } from '@/components/olive/teaching/assignment-settings'
import { CourseHeader, NothingToTeach } from '@/components/olive/teaching/course-header'
import { GradeSetup } from '@/components/olive/teaching/grade-setup'
import { MarkSheet } from '@/components/olive/teaching/mark-sheet'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { teachingHref } from '@/lib/routes'
import { requireRole } from '@/server/auth/current-user'
import { getCollection, getMarkbook } from '@/server/queries/teaching'
import { getInstitutionSettings } from '@/server/queries/institution'
import { taughtCourses } from '@/server/queries/taught-courses'
import { chosenCourse } from '@/server/teaching/access'

/** The whole class's marks, or with `?item=`, one item's marks to fill in. */
export default async function GradingPage({
  searchParams,
}: {
  searchParams: Promise<{ course?: string; item?: string }>
}) {
  const user = await requireRole('educator', 'admin')
  const params = await searchParams
  const taught = await taughtCourses(user)
  const course = chosenCourse(taught, params.course)
  if (!course) return <NothingToTeach title="Grading" />
  const { categories, items, students } = await getMarkbook(course)
  const item = items.find((i) => i.id === params.item)
  if (params.item && !item) notFound()
  const { timeZone } = await getInstitutionSettings(user.orgId)
  const collection = item && (await getCollection(item))

  return (
    <>
      <CourseHeader screen="grading" title="Grading" course={course} taught={taught} />
      <section className="mb-4 rounded-lg bg-card p-5 shadow-card-lg">
        {item ? (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-bold text-foreground">{item.name}</h2>
              <Link
                href={teachingHref('grading', course.id)}
                className="text-xs font-bold text-primary-strong underline"
              >
                Back to all marks
              </Link>
            </div>
            <MarkSheet
              // Rebuilt when a save changes what is on file, so the boxes show it.
              key={`${item.id} ${JSON.stringify(students.map((s) => s.marks[item.id]))}`}
              courseId={course.id}
              item={item}
              students={students}
              handedIn={collection?.assignment ? collection.latest : undefined}
            />
          </>
        ) : (
          <>
            <h2 className="mb-3 text-[15px] font-bold text-foreground">Marks</h2>
            {students.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No students yet.{' '}
                <Link
                  href={teachingHref('roster', course.id)}
                  className="font-bold text-primary-strong underline"
                >
                  Enroll some
                </Link>
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Course grade</TableHead>
                    {items.map((i) => (
                      <TableHead key={i.id}>
                        <Link
                          href={teachingHref('grading', course.id, i.id)}
                          className="text-primary-strong underline"
                        >
                          {i.name}
                        </Link>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {students.map((student) => (
                    <TableRow key={student.userId}>
                      <TableCell className="font-semibold whitespace-nowrap">
                        {student.name}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{student.grade}</TableCell>
                      {items.map((i) => (
                        <TableCell key={i.id} className="whitespace-nowrap">
                          {student.marks[i.id]
                            ? `${student.marks[i.id]!.points} / ${i.pointsPossible}`
                            : '—'}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </>
        )}
      </section>
      {item && collection && (
        <AssignmentSettings
          key={item.id}
          courseId={course.id}
          item={item}
          assignment={collection.assignment}
          timeZone={timeZone}
        />
      )}
      {!item && (
        <GradeSetup
          courseId={course.id}
          categories={categories}
          items={items}
          timeZone={timeZone}
        />
      )}
    </>
  )
}
