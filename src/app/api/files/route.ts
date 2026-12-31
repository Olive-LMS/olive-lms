import { after } from 'next/server'
import { getEnv } from '@/lib/env'
import type { FileView } from '@/lib/files'
import { getCurrentUser } from '@/server/auth/current-user'
import { mayUpload, storeFile, sweepFiles } from '@/server/files/files'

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
  if (!user) return refuse(401, 'Sign in again, then choose the file.')
  const courseId = new URL(request.url).searchParams.get('course') ?? ''
  if (!(await mayUpload(user, courseId))) return refuse(404, 'That course isn’t one of yours.')

  const typedName = request.headers.get('x-file-name')
  if (!typedName) return refuse(400, 'The file has no name.')
  const size = Number(request.headers.get('content-length'))
  if (!request.body || !(size > 0)) return refuse(400, 'That file is empty.')
  const limit = getEnv().UPLOAD_MAX_MB
  if (size > limit * 1_000_000) return refuse(413, `Files can be at most ${limit} MB.`)

  let name: string
  try {
    name = decodeURIComponent(typedName)
  } catch {
    return refuse(400, 'The file’s name can’t be read.')
  }
  const file = await storeFile(user, {
    courseId,
    name,
    contentType: request.headers.get('content-type') || 'application/octet-stream',
    size,
    body: request.body,
  })
  if (!file) return refuse(429, 'You have too many uploads waiting. Try again tomorrow.')

  after(() => sweepFiles(courseId))
  return Response.json({ id: file.id, name: file.name, size: file.size } satisfies FileView)
}
