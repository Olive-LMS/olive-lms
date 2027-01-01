import { ActionButton } from '@/components/olive/form/action-button'
import { ActionForm } from '@/components/olive/form/action-form'
import { SelectField, TextAreaField } from '@/components/olive/form/field'
import { CourseHeader, NothingToTeach } from '@/components/olive/teaching/course-header'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { requireRole } from '@/server/auth/current-user'
import { getRoster } from '@/server/queries/teaching'
import { taughtCourses } from '@/server/queries/taught-courses'
import { chosenCourse } from '@/server/teaching/access'
import { enrollPeople, removePerson } from '@/server/teaching/roster-actions'

const ROLE_LABEL = {
  student: 'Student',
  ta: 'Teaching assistant',
  instructor: 'Instructor',
} as const

export default async function RosterPage({
  searchParams,
}: {
  searchParams: Promise<{ course?: string }>
}) {
  const user = await requireRole('educator', 'admin')
  const params = await searchParams
  const taught = await taughtCourses(user)
  const course = chosenCourse(taught, params.course)
  if (!course) return <NothingToTeach title="Roster" />
  const people = await getRoster(course.id)

  return (
    <>
      <CourseHeader screen="roster" title="Roster" course={course} taught={taught} />
      <section className="mb-4 rounded-lg bg-card p-5 shadow-card-lg">
        <h2 className="mb-3 text-[15px] font-bold text-foreground">In this course</h2>
        {people.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nobody yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {people.map((person) => (
                <TableRow key={person.userId}>
                  <TableCell className="font-semibold">{person.name}</TableCell>
                  <TableCell>{person.email}</TableCell>
                  <TableCell>{ROLE_LABEL[person.role]}</TableCell>
                  <TableCell className="text-right">
                    <ActionButton
                      action={removePerson}
                      values={{ courseId: course.id, userId: person.userId }}
                      confirm={`Remove ${person.name} from ${course.code}? Their progress and marks are kept, and come back if you enroll them again.`}
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${person.name}`}
                    >
                      Remove
                    </ActionButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
      <section className="rounded-lg bg-card p-5 shadow-card-lg">
        <h2 className="mb-4 text-[15px] font-bold text-foreground">Enroll people</h2>
        <ActionForm
          key={course.id}
          action={enrollPeople}
          hidden={{ courseId: course.id }}
          submitLabel="Enroll"
          adds
        >
          <TextAreaField
            label="Email addresses"
            name="emails"
            hint="One or many, separated by spaces, commas or new lines. Each needs an account already."
          />
          <SelectField
            label="As"
            name="role"
            className="max-w-60"
            options={[
              { value: 'student', label: ROLE_LABEL.student },
              { value: 'instructor', label: ROLE_LABEL.instructor },
            ]}
          />
        </ActionForm>
      </section>
    </>
  )
}
