import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { teachingHref } from '@/lib/routes'
import type { TaughtCourse } from '@/server/queries/taught-courses'

/** A teaching screen's title, and a way to the same screen for another course. */
export function CourseHeader({
  screen,
  title,
  course,
  taught,
}: {
  screen: 'content' | 'grading' | 'roster'
  title: string
  course: TaughtCourse
  taught: readonly TaughtCourse[]
}) {
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-[22px] font-extrabold tracking-tight">{title}</h1>
        <span className="text-sm text-muted-foreground">
          {course.code} · {course.name}
        </span>
        <PublishedBadge isPublished={course.publishedAt !== null} />
      </div>
      {taught.length > 1 && (
        <nav
          aria-label="Courses"
          className="mb-5 flex w-fit max-w-full flex-wrap items-center gap-1 rounded-lg bg-muted p-1"
        >
          {taught.map((c) => (
            <Link
              key={c.id}
              href={teachingHref(screen, c.id)}
              aria-current={c.id === course.id ? 'page' : undefined}
              className={`rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap ${
                c.id === course.id
                  ? 'bg-card text-foreground shadow-pop'
                  : 'text-muted-foreground-subtle'
              }`}
            >
              {c.code}
            </Link>
          ))}
        </nav>
      )}
    </>
  )
}

export function PublishedBadge({ isPublished }: { isPublished: boolean }) {
  return (
    <Badge variant={isPublished ? 'mint' : 'grey'}>{isPublished ? 'Published' : 'Draft'}</Badge>
  )
}

/** What a teaching screen shows someone with no course to run yet. */
export function NothingToTeach({ title }: { title: string }) {
  return (
    <>
      <h1 className="mb-4 text-[22px] font-extrabold tracking-tight">{title}</h1>
      <div className="rounded-lg bg-card px-6 py-14 text-center shadow-card-lg">
        <p className="text-base font-extrabold tracking-tight text-foreground">
          You aren’t teaching any courses yet
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          <Link href="/teaching" className="font-bold text-primary-strong underline">
            Create a course
          </Link>
          , or ask an administrator to add you to one.
        </p>
      </div>
    </>
  )
}
