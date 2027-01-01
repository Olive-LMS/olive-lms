import { IMAGE_TYPES } from '@/lib/files'
import { getStorage } from '@/server/adapters/storage'
import { getCurrentUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { readableFile } from '@/server/files/files'

/** A file, for someone who may read it. Everybody else is told there is none. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ file: string }> },
): Promise<Response> {
  const user = await getCurrentUser()
  const file = user && (await readableFile(user, (await params).file, requestNow()))
  if (!file) return new Response('Not found', { status: 404 })

  // A file never changes, so its id is enough to tell a browser that the copy
  // it holds is current. It still has to ask, which is when access is checked.
  const etag = `"${file.id}"`
  const headers = new Headers({ 'cache-control': 'private, no-cache', etag })
  if (request.headers.get('if-none-match') === etag) {
    return new Response(null, { status: 304, headers })
  }
  const body = await getStorage().get(file.id)
  if (!body) return new Response('Not found', { status: 404 })

  const shown = IMAGE_TYPES.includes(file.contentType)
  headers.set('content-type', shown ? file.contentType : 'application/octet-stream')
  headers.set('content-length', String(file.size))
  headers.set(
    'content-disposition',
    `${shown ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
  )
  // Whoever uploaded this chose what is in it. It may be looked at or saved,
  // and never run as a page of this site.
  headers.set('x-content-type-options', 'nosniff')
  headers.set('content-security-policy', "default-src 'none'; sandbox")
  return new Response(body, { headers })
}
