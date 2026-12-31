import { asc, eq } from 'drizzle-orm'
import type { Database } from '@/db/client'
import { lessonBlocks } from '@/db/schema'
import type { LessonBlockContent } from '@/fixtures/types'
import { getEnv } from '@/lib/env'
import { parseRichText } from '@/lib/rich-text'
import { parseVideoLink, webAddress } from '@/lib/video-link'
import { field } from '../form'

export const blocksOf = (tx: Database, lessonId: string) =>
  tx
    .select()
    .from(lessonBlocks)
    .where(eq(lessonBlocks.lessonId, lessonId))
    .orderBy(asc(lessonBlocks.ordinal), asc(lessonBlocks.id))

/** A block as a form sent it, or the reason it cannot be saved. */
export function readBlock(form: FormData): LessonBlockContent | string {
  switch (field(form, 'kind')) {
    case 'text': {
      const doc = parseRichText(field(form, 'doc'))
      return doc ? { kind: 'text', data: { doc } } : 'Write something first.'
    }
    case 'video': {
      const video = parseVideoLink(field(form, 'url'))
      return video
        ? { kind: 'video', data: { url: video.url } }
        : 'Paste a YouTube or Vimeo link, or an https:// link that ends in .mp4 or .webm.'
    }
    case 'embed': {
      const url = webAddress(field(form, 'url'))
      if (!url) return 'Paste the address of the page, starting with https://.'
      // Framed, a page of this site could be driven by whoever wrote the lesson
      // as the student reading it.
      if (url.host === new URL(getEnv().APP_URL).host) return 'Embed a page from another site.'
      const title = field(form, 'title')
      if (title === '' || title.length > 200) return 'Say what it is, in at most 200 characters.'
      return { kind: 'embed', data: { url: url.href, title } }
    }
    default:
      return 'Choose what to add.'
  }
}
