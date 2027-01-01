import { getTranslations } from 'next-intl/server'
import { after } from 'next/server'
import { getEnv } from '@/lib/env'
import type { FileView } from '@/lib/files'
import { getCurrentUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { mayUpload, storeFile, sweepFiles, type FileOwner } from '@/server/files/files'

const refuse = (status: number, error: string) => Response.json({ error }, { status })

/**
 * Takes one file as the body of the request, so it is written to storage as
 * it arrives and never held in memory.
 *
 * Its name comes in a header of our own. A page on another site cannot send
 * one without this server's permission, so it cannot upload as whoever is
 * signed in here.
 */
export async function POST(request: Request): Promise<Response> {
  const user = await getCurrentUser()
  const t = await getTranslations('form.file')
  if (!user) return refuse(401, t('signInAgain'))
  const courseId = new URL(request.url).searchParams.get('course') ?? ''
  const owner = { ownerKind: 'course', courseId } satisfies FileOwner
  if (!(await mayUpload(user, owner))) return refuse(404, t('notYourCourse'))

  const typedName = request.headers.get('x-file-name')
  if (!typedName) return refuse(400, t('noName'))
  const size = Number(request.headers.get('content-length'))
  if (!request.body || !(size > 0)) return refuse(400, t('empty'))
  const limit = getEnv().UPLOAD_MAX_MB
  if (size > limit * 1_000_000) return refuse(413, t('tooLarge', { limit }))

  let name: string
  try {
    name = decodeURIComponent(typedName)
  } catch {
    return refuse(400, t('unreadableName'))
  }
  const now = requestNow()
  const contentType = request.headers.get('content-type') || 'application/octet-stream'
  const file = await storeFile(user, { owner, name, contentType, size, body: request.body }, now)
  if (!file) return refuse(429, t('tooManyWaiting'))

  after(() => sweepFiles(user, owner, now))
  return Response.json({ id: file.id, name: file.name, size: file.size } satisfies FileView)
}
