import { Fragment } from 'react'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { Breadcrumbs } from '@/components/olive/breadcrumbs'
import { LessonActions } from '@/components/olive/lesson/lesson-actions'
import { LessonBlock } from '@/components/olive/lesson/lesson-block'
import { LessonProgressStepper } from '@/components/olive/lesson/lesson-progress-stepper'
import { NotesPanel } from '@/components/olive/lesson/notes-panel'
import { TranscriptPanel } from '@/components/olive/lesson/transcript-panel'
import { LessonVideoProvider } from '@/components/olive/lesson/video-context'
import { Badge } from '@/components/ui/badge'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { getLesson } from '@/server/queries/lesson'

/**
 * `getLesson` returns `null` for four different reasons — an unknown
 * course, unit, or lesson id; a lesson that does not actually belong to the
 * unit or course the route names; or a unit release has not opened yet —
 * and this page cannot tell which one it got, nor does it need to: every
 * case is a route that does not resolve to a page this learner may see
 * right now, and `notFound()` is the correct response to all four.
 */
export default async function LessonPage({
  params,
}: {
  params: Promise<{ course: string; unit: string; lesson: string }>
}) {
  const user = await requireUser()
  const t = await getTranslations('lesson')
  const { course, unit, lesson } = await params
  const view = await getLesson(user.id, course, unit, lesson, requestNow())
  if (!view) notFound()
  const hasVideo = view.blocks.some((block) => block.kind === 'video')

  return (
    <>
      {/* The unit crumb has nowhere of its own to link to — this app has no
          page scoped to a single unit, only the course journey that lists
          all of them — so it points at the same `courseHref` the course
          crumb does. The source design's own prototype makes the same
          choice: both crumbs navigate to the same course screen there too,
          differing only in label. */}
      <Breadcrumbs
        className="mb-3"
        items={[
          { label: view.courseName, href: view.courseHref },
          { label: view.unitTitle, href: view.courseHref },
          { label: view.title },
        ]}
      />

      <div className="mb-1 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{view.title}</h1>
        <Badge variant="grey">{view.courseCode}</Badge>
      </div>
      <div className="mb-5 flex items-center gap-2">
        <Badge variant="dark">{t('number', { ordinal: view.ordinal })}</Badge>
        <span className="text-[13px] font-semibold text-muted-foreground-subtle">
          {view.subtitle}
        </span>
      </div>

      <LessonProgressStepper steps={view.steps} remainingSeconds={view.remainingSeconds} />

      <LessonVideoProvider>
        <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            {view.blocks.length === 0 && (
              <p className="rounded-lg bg-card px-6 py-10 text-center text-sm text-muted-foreground shadow-card-lg">
                {t('empty')}
              </p>
            )}
            {view.blocks.map((block) => (
              <Fragment key={block.id}>
                <LessonBlock
                  block={block}
                  video={{
                    lessonId: view.id,
                    title: view.title,
                    durationSeconds: view.durationSeconds,
                    startAt: view.positionSeconds,
                    cues: view.transcript,
                  }}
                />
                {block.kind === 'video' && view.transcript.length > 0 && (
                  <TranscriptPanel cues={view.transcript} />
                )}
              </Fragment>
            ))}
            <LessonActions
              lessonId={view.id}
              courseHref={view.courseHref}
              nextHref={view.nextHref}
              completed={view.completed}
            />
          </div>

          <NotesPanel lessonId={view.id} hasVideo={hasVideo} notes={view.notes} />
        </div>
      </LessonVideoProvider>
    </>
  )
}
