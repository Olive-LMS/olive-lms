import { notFound } from 'next/navigation'
import { Breadcrumbs } from '@/components/olive/breadcrumbs'
import { LessonPlayer } from '@/components/olive/lesson/lesson-player'
import { LessonProgressStepper } from '@/components/olive/lesson/lesson-progress-stepper'
import { NotesPanel } from '@/components/olive/lesson/notes-panel'
import { TranscriptPanel } from '@/components/olive/lesson/transcript-panel'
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
  const { course, unit, lesson } = await params
  const view = await getLesson(user.id, course, unit, lesson, requestNow())
  if (!view) notFound()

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
        <Badge variant="dark">Lesson {view.ordinal}</Badge>
        <span className="text-[13px] font-semibold text-muted-foreground-subtle">
          {view.subtitle}
        </span>
      </div>

      <LessonProgressStepper steps={view.steps} remainingSeconds={view.remainingSeconds} />

      <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <div>
          <LessonPlayer
            title={view.title}
            courseHref={view.courseHref}
            durationSeconds={view.durationSeconds}
            positionSeconds={view.positionSeconds}
            completed={view.completed}
          />
          <TranscriptPanel cues={view.transcript} />
        </div>

        <NotesPanel notes={view.notes} />
      </div>
    </>
  )
}
