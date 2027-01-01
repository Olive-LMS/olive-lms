import { Field, SelectField } from '@/components/olive/form/field'
import type { Term } from '@/fixtures/types'
import type { TaughtCourse } from '@/server/queries/taught-courses'

/** What there is to say about a course itself, for creating one or changing it. */
export function CourseFields({ terms, course }: { terms: readonly Term[]; course?: TaughtCourse }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Field
        label="Course code"
        name="code"
        maxLength={20}
        placeholder="PSY101"
        defaultValue={course?.code}
      />
      <SelectField
        label="Term"
        name="termId"
        defaultValue={course?.termId}
        options={terms.map((t) => ({ value: t.id, label: t.name }))}
      />
      <Field label="Course name" name="name" maxLength={200} defaultValue={course?.name} />
      <Field
        label="Tagline (optional)"
        name="tagline"
        maxLength={200}
        required={false}
        defaultValue={course?.tagline}
      />
    </div>
  )
}
