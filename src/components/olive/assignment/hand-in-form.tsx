import { ActionForm } from '@/components/olive/form/action-form'
import { Field } from '@/components/olive/form/field'
import { FileField } from '@/components/olive/form/file-field'
import { RichTextField } from '@/components/olive/form/rich-text-field'
import { MAX_FILES } from '@/lib/files'
import type { AssignmentView } from '@/server/queries/assignment'
import { handIn } from '@/server/learning/assignment-actions'

/** Where a student puts their work, with a place for each kind this assignment takes. */
export function HandInForm({ assignment, maxMb }: { assignment: AssignmentView; maxMb: number }) {
  const { itemId, courseId, accepts, attempts } = assignment
  return (
    <ActionForm
      action={handIn}
      hidden={{ itemId, attempt: String(attempts.length + 1) }}
      submitLabel={attempts.length === 0 ? 'Hand in' : 'Hand in again'}
      adds
    >
      {accepts.text && <RichTextField label="Your answer" name="body" />}
      {accepts.link && (
        <Field
          label="Link"
          name="link"
          type="url"
          required={false}
          hint="Starting with https://. Check that your teacher is allowed to open it."
        />
      )}
      {accepts.files && (
        <FileField
          label="Files"
          courseId={courseId}
          maxMb={maxMb}
          max={MAX_FILES}
          hint={`Up to ${MAX_FILES} files, ${maxMb} MB each.`}
        />
      )}
    </ActionForm>
  )
}
