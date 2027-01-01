import { useTranslations } from 'next-intl'
import { FileLink } from '@/components/olive/file-link'
import { RichTextView } from '@/components/olive/lesson/rich-text-view'
import { Badge } from '@/components/ui/badge'
import type { AttemptView } from '@/server/queries/assignment'

/** Everything one student has handed in for an assignment, the latest first. */
export function Attempts({ attempts }: { attempts: readonly AttemptView[] }) {
  const t = useTranslations('assignment.attempts')
  return (
    <ol className="flex flex-col gap-4">
      {attempts.map((attempt) => (
        <li key={attempt.id} className="rounded-md border border-border p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-foreground">
              {t('attempt', { number: attempt.attempt })}
            </h3>
            {attempt.isLate && <Badge variant="grey">{t('late')}</Badge>}
          </div>
          <p className="mt-1 text-xs break-words text-muted-foreground">
            {t('receipt', { date: new Date(attempt.submittedAt), id: attempt.id })}
          </p>
          <div className="mt-3 flex flex-col gap-3">
            {attempt.body && <RichTextView doc={attempt.body} />}
            {attempt.link && (
              <a
                href={attempt.link}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-bold break-all text-primary-strong underline"
              >
                {attempt.link}
              </a>
            )}
            {attempt.files.map((file) => (
              <FileLink key={file.id} file={file} />
            ))}
          </div>
        </li>
      ))}
    </ol>
  )
}
