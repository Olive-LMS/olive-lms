import { notFound } from 'next/navigation'
import { Attempts } from '@/components/olive/assignment/attempts'
import { HandInForm } from '@/components/olive/assignment/hand-in-form'
import { StatusBadge } from '@/components/olive/assignment/status-badge'
import { Breadcrumbs } from '@/components/olive/breadcrumbs'
import { RichTextView } from '@/components/olive/lesson/rich-text-view'
import { getEnv } from '@/lib/env'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { getAssignment, type AssignmentView } from '@/server/queries/assignment'

const CARD = 'rounded-lg bg-card p-5 shadow-card-lg'
const HEADING = 'mb-3 text-[15px] font-bold text-foreground'

/** Why there is no form, or null when there should be one. */
function closedReason({ isStudent, window }: AssignmentView): string | null {
  if (!isStudent) return 'You teach this course, so there is nothing for you to hand in.'
  if (window.closed === 'time') return 'This is closed, so nothing more can be handed in.'
  if (window.closed === 'attempts') return 'You have used every attempt.'
  return null
}

export default async function AssignmentPage({
  params,
}: {
  params: Promise<{ course: string; item: string }>
}) {
  const user = await requireUser()
  const { course, item } = await params
  const view = await getAssignment(user.id, course, item, requestNow())
  if (!view) notFound()
  const closed = closedReason(view)
  const { attemptsLeft } = view.window

  return (
    <>
      <Breadcrumbs
        className="mb-3"
        items={[
          { label: 'My course list', href: '/courses' },
          { label: view.courseName, href: view.courseHref },
          { label: view.name },
        ]}
      />
      <div className="mb-1 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{view.name}</h1>
        <StatusBadge status={view.status} />
      </div>
      <p className="mb-5 text-sm text-foreground">
        Due {view.dueLabel} · {view.pointsPossible} points. {view.lateLabel}
      </p>

      <div className="flex max-w-3xl flex-col gap-[18px]">
        {view.mark && (
          <section className={CARD}>
            <h2 className={HEADING}>Your mark</h2>
            <p className="text-2xl font-extrabold text-foreground">
              {view.mark.points} / {view.pointsPossible}
            </p>
            {view.mark.feedback && (
              <p className="mt-2 text-sm text-foreground">{view.mark.feedback}</p>
            )}
          </section>
        )}
        {view.instructions && (
          <section className={CARD}>
            <h2 className={HEADING}>What to do</h2>
            <RichTextView doc={view.instructions} />
          </section>
        )}
        <section className={CARD}>
          <h2 className={HEADING}>Hand in</h2>
          {closed ? (
            <p className="text-sm text-foreground">{closed}</p>
          ) : (
            <>
              {(view.wouldBeLate || attemptsLeft !== null) && (
                <p className="mb-4 text-sm text-foreground">
                  {view.wouldBeLate && 'The due date has passed, so this will be shown as late. '}
                  {attemptsLeft !== null &&
                    `You have ${attemptsLeft} ${attemptsLeft === 1 ? 'attempt' : 'attempts'} left.`}
                </p>
              )}
              <HandInForm assignment={view} maxMb={getEnv().UPLOAD_MAX_MB} />
            </>
          )}
        </section>
        {view.attempts.length > 0 && (
          <section className={CARD}>
            <h2 className={HEADING}>What you handed in</h2>
            <Attempts attempts={view.attempts} />
          </section>
        )}
      </div>
    </>
  )
}
