import { asc, eq } from 'drizzle-orm'
import type { Database } from '@/db/client'
import { lessonBlocks } from '@/db/schema'
import type { LessonBlockContent } from '@/fixtures/types'
import { getEnv } from '@/lib/env'
import { IMAGE_TYPES } from '@/lib/files'
import { parseRichText } from '@/lib/rich-text'
import { parseVideoLink, webAddress } from '@/lib/video-link'
import type { CurrentUser } from '../auth/current-user'
import { claimFiles } from '../files/files'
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
    case 'image': {
      const fileId = field(form, 'fileId')
      const alt = field(form, 'alt')
      if (!fileId) return 'Choose a picture.'
      if (alt === '' || alt.length > 500) {
        return 'Describe the picture for someone who can’t see it, in at most 500 characters.'
      }
      return { kind: 'image', fileId, data: { alt } }
    }
    case 'file': {
      const fileId = field(form, 'fileId')
      const title = field(form, 'title')
      if (!fileId) return 'Choose a file.'
      if (title === '' || title.length > 200) return 'Say what it is, in at most 200 characters.'
      return { kind: 'file', fileId, data: { title } }
    }
    default:
      return 'Choose what to add.'
  }
}

/** Why this block's file cannot be used, or null when it can or there is none. */
export async function fileProblem(
  tx: Database,
  user: CurrentUser,
  courseId: string,
  content: LessonBlockContent,
  currentFileId?: string | null,
): Promise<string | null> {
  if (!('fileId' in content) || content.fileId === currentFileId) return null
  const claimed = await claimFiles(tx, user, courseId, [content.fileId])
  if (!claimed) return 'That upload is no longer here. Choose the file again.'
  return content.kind === 'image' && !IMAGE_TYPES.includes(claimed[0]!.contentType)
    ? 'That isn’t a picture Olive can show. Use a PNG, JPEG, GIF, WebP or AVIF file.'
    : null
}
