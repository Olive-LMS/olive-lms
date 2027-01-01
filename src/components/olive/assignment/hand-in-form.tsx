import { useTranslations } from 'next-intl'
import { ActionForm } from '@/components/olive/form/action-form'
import { Field } from '@/components/olive/form/field'
import { FileField } from '@/components/olive/form/file-field'
import { RichTextField } from '@/components/olive/form/rich-text-field'
import { MAX_FILES } from '@/lib/files'
import type { AssignmentView } from '@/server/queries/assignment'
import { handIn } from '@/server/learning/assignment-actions'

/** Where a student puts their work, with a place for each kind this assignment takes. */
export function HandInForm({ assignment, maxMb }: { assignment: AssignmentView; maxMb: number }) {
  const t = useTranslations('assignment.handIn')
  const { itemId, courseId, accepts, attempts } = assignment
  return (
    <ActionForm
      action={handIn}
      hidden={{ itemId, attempt: String(attempts.length + 1) }}
      submitLabel={t(attempts.length === 0 ? 'submit' : 'submitAgain')}
      adds
    >
      {accepts.text && <RichTextField label={t('answer')} name="body" />}
      {accepts.link && (
        <Field label={t('link')} name="link" type="url" required={false} hint={t('linkHint')} />
      )}
      {accepts.files && (
        <FileField
          label={t('files')}
          courseId={courseId}
          maxMb={maxMb}
          max={MAX_FILES}
          hint={t('filesHint', { max: MAX_FILES, limit: maxMb })}
        />
      )}
    </ActionForm>
  )
}
