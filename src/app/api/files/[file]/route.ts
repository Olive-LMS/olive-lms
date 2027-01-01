import { getTranslations } from 'next-intl/server'
import { IMAGE_TYPES } from '@/lib/files'
import { getStorage } from '@/server/adapters/storage'
import { getCurrentUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { byteRange } from '@/server/files/byte-range'
import { readableFile } from '@/server/files/files'

const missing = async () =>
  new Response((await getTranslations('common'))('fileNotFound'), { status: 404 })

/** A file, for someone who may read it. Everybody else is told there is none. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ file: string }> },
): Promise<Response> {
  const user = await getCurrentUser()
  const file = user && (await readableFile(user, (await params).file, requestNow()))
  if (!file) return missing()

  // A file never changes, so its id is enough to tell a browser that the copy
  // it holds is current. It still has to ask, which is when access is checked.
  const etag = `"${file.id}"`
  const headers = new Headers({
    'accept-ranges': 'bytes',
    'cache-control': 'private, no-cache',
    etag,
  })
  if (request.headers.get('if-none-match') === etag) {
    return new Response(null, { status: 304, headers })
  }
  // A range is for reading the file, and only of the copy `if-range` names.
  const ifRange = request.headers.get('if-range')
  const range =
    request.method === 'GET' && (ifRange === null || ifRange === etag)
      ? byteRange(request.headers.get('range'), file.size)
      : null
  if (range === 'unsatisfiable') {
    headers.set('content-range', `bytes */${file.size}`)
    return new Response(null, { status: 416, headers })
  }
  const body = await getStorage().get(file.id, range ?? undefined)
  if (!body) return missing()
  // `HEAD` wants only the headers, and a reader who has left gets nothing. Next.js
  // drops the body in both cases and does not close what is behind it.
  const unread = request.method === 'HEAD' || request.signal.aborted
  if (unread) await body.cancel()
  if (range) headers.set('content-range', `bytes ${range.start}-${range.end}/${file.size}`)

  const shown = IMAGE_TYPES.includes(file.contentType)
  headers.set('content-type', shown ? file.contentType : 'application/octet-stream')
  headers.set('content-length', String(range ? range.end - range.start + 1 : file.size))
  headers.set(
    'content-disposition',
    `${shown ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
  )
  // Whoever uploaded this chose what is in it. It may be looked at or saved,
  // and never run as a page of this site.
  headers.set('x-content-type-options', 'nosniff')
  headers.set('content-security-policy', "default-src 'none'; sandbox")
  return new Response(unread ? null : body, { status: range ? 206 : 200, headers })
}
