import { useTranslations } from 'next-intl'
import { FileLink } from '@/components/olive/file-link'
import { ClientMessages } from '@/i18n/client-messages'
import { fileHref } from '@/lib/files'
import type { Cue } from '@/lib/transcript'
import type { BlockView } from '@/server/queries/lesson'
import { LessonVideo } from './lesson-video'
import { RichTextView } from './rich-text-view'

/** One block of a lesson, as a student sees it. */
export function LessonBlock({
  block,
  video,
}: {
  block: BlockView
  /** What the lesson knows about its one video. */
  video: {
    title: string
    durationSeconds: number
    cues: readonly Cue[]
    lessonId?: string
    startAt?: number
  }
}) {
  const t = useTranslations('lesson')
  switch (block.kind) {
    case 'text':
      return (
        <div className="rounded-lg bg-card p-5 shadow-card-lg">
          <RichTextView doc={block.data.doc} />
        </div>
      )
    case 'video':
      return (
        <ClientMessages of={['lesson']}>
          <LessonVideo key={block.data.url} url={block.data.url} {...video} />
        </ClientMessages>
      )
    case 'embed':
      return (
        <div className="rounded-lg bg-card p-3.5 shadow-card-lg">
          <iframe
            src={block.data.url}
            title={block.data.title}
            loading="lazy"
            allowFullScreen
            // Everything a page needs to work, and no way to send the student's
            // own tab somewhere else.
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
            className="aspect-video w-full rounded-md border border-border"
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {block.data.title} ·{' '}
            <a
              href={block.data.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-primary-strong underline"
            >
              {t('openInNewTab')}
            </a>
          </p>
        </div>
      )
    case 'image':
      return (
        <div className="rounded-lg bg-card p-3.5 shadow-card-lg">
          {/* eslint-disable-next-line @next/next/no-img-element -- its size is not known, and
              the image optimizer would ask for it without the reader's session. */}
          <img
            src={fileHref(block.file.id)}
            alt={block.data.alt}
            className="mx-auto max-h-[70vh] max-w-full rounded-md"
          />
        </div>
      )
    case 'file':
      return (
        <div className="rounded-lg bg-card p-3.5 shadow-card-lg">
          <FileLink file={block.file} title={block.data.title} />
        </div>
      )
  }
}
