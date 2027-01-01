import { ActionButton } from '@/components/olive/form/action-button'
import { ActionForm } from '@/components/olive/form/action-form'
import { Disclosure } from '@/components/olive/form/disclosure'
import { CheckField, Field, SelectField } from '@/components/olive/form/field'
import { RichTextField } from '@/components/olive/form/rich-text-field'
import type { Assignment, GradeItem } from '@/fixtures/types'
import { dayOf } from '@/lib/zoned-time'
import { saveAssignment, stopCollecting } from '@/server/teaching/assignment-actions'

/** Whether students hand work in for an item, and how. */
export function AssignmentSettings({
  courseId,
  item,
  assignment,
  timeZone,
}: {
  courseId: string
  item: GradeItem
  assignment: Assignment | null
  timeZone: string
}) {
  const values = { courseId, itemId: item.id }
  return (
    <section className="rounded-lg bg-card p-5 shadow-card-lg">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold text-foreground">Handing in</h2>
        {assignment && (
          <ActionButton
            action={stopCollecting}
            values={values}
            confirm={`Stop students handing in “${item.name}”?`}
            variant="ghost"
            size="sm"
          >
            Stop handing in
          </ActionButton>
        )}
      </div>
      <p className="mt-1 mb-4 text-xs text-muted-foreground">
        {assignment
          ? 'Students hand this in on Olive.'
          : 'Students don’t hand this in on Olive. You can still give marks for it.'}
      </p>
      <Disclosure label={assignment ? 'Change how' : 'Let students hand this in'}>
        <ActionForm action={saveAssignment} hidden={values} submitLabel="Save">
          <RichTextField
            label="Instructions"
            name="instructions"
            defaultValue={assignment?.instructions ?? undefined}
          />
          <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
            <legend className="mb-2 text-xs font-bold text-foreground">
              What students can hand in
            </legend>
            <CheckField
              label="Text typed here"
              name="acceptsText"
              defaultChecked={assignment?.acceptsText ?? true}
            />
            <CheckField
              label="Files"
              name="acceptsFiles"
              defaultChecked={assignment?.acceptsFiles ?? true}
            />
            <CheckField
              label="A link"
              name="acceptsLink"
              defaultChecked={assignment?.acceptsLink ?? false}
            />
          </fieldset>
          <div className="grid gap-4 md:grid-cols-3">
            <SelectField
              label="Late work"
              name="late"
              defaultValue={assignment?.latePolicy ?? 'accept'}
              options={[
                { value: 'accept', label: 'Accept, and show as late' },
                { value: 'until', label: 'Accept until a date' },
                { value: 'refuse', label: 'Don’t accept' },
              ]}
            />
            <Field
              label="Last day for late work"
              name="lateUntil"
              type="date"
              required={false}
              defaultValue={
                assignment?.lateUntil ? dayOf(assignment.lateUntil, timeZone) : undefined
              }
              hint="Only for “Accept until a date”."
            />
            <Field
              label="Attempts"
              name="attempts"
              inputMode="numeric"
              required={false}
              defaultValue={assignment?.maxAttempts ?? undefined}
              hint="Leave empty for no limit."
            />
          </div>
        </ActionForm>
      </Disclosure>
    </section>
  )
}
