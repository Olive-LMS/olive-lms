import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { ActionButton } from '@/components/olive/form/action-button'
import { Icon } from '@/components/olive/icon'
import { Button } from '@/components/ui/button'
import { completeLesson, reopenLesson } from '@/server/learning/lesson-actions'

/** The end of a lesson: back, mark it complete, and on to the next one. */
export function LessonActions({
  lessonId,
  courseHref,
  nextHref,
  completed,
}: {
  lessonId: string
  courseHref: string
  nextHref: string | null
  completed: boolean
}) {
  const t = useTranslations('lesson.actions')
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button asChild size="sm">
        <Link href={courseHref}>
          <Icon name="caret-left" size={12} aria-hidden />
          {t('back')}
        </Link>
      </Button>
      {completed ? (
        <>
          <span className="inline-flex items-center gap-1.5 px-2 text-xs font-bold text-foreground">
            <Icon name="check-c" size={16} className="text-primary-strong" aria-hidden />
            {t('completed')}
          </span>
          <ActionButton action={reopenLesson} values={{ lessonId }} variant="ghost" size="sm">
            {t('reopen')}
          </ActionButton>
        </>
      ) : (
        <ActionButton action={completeLesson} values={{ lessonId }} variant="olive" size="sm">
          {t('complete')}
          <Icon name="check" size={12} aria-hidden />
        </ActionButton>
      )}
      {nextHref && (
        <Button asChild size="sm" variant={completed ? 'olive' : 'default'}>
          <Link href={nextHref}>
            {t('next')}
            <Icon name="caret-right" size={12} aria-hidden />
          </Link>
        </Button>
      )}
    </div>
  )
}
