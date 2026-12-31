/** Where a video plays from, which decides whose controls it gets. */
export type VideoSource = { provider: 'youtube' | 'vimeo' | 'file'; url: string }

const VIDEO_FILE = /\.(mp4|m4v|webm|ogv|mov)$/i
const YOUTUBE_ID = /^[\w-]{11}$/

/**
 * Reads a pasted link into one of the kinds of video a lesson can play, or
 * null when it is none of them.
 *
 * A YouTube or Vimeo link is rewritten to its plain form, so the playlist and
 * tracking parameters that come with a copied one are dropped.
 */
export function parseVideoLink(typed: string): VideoSource | null {
  const text = typed.trim()
  // A path on this site, such as an uploaded file.
  if (/^\/[^/\\]/.test(text)) return VIDEO_FILE.test(text) ? { provider: 'file', url: text } : null

  const link = webAddress(text)
  if (!link) return null
  const host = link.hostname.replace(/^(www|m)\./, '')
  const path = link.pathname.split('/').filter(Boolean)

  if (host === 'youtu.be') return youtube(path[0])
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const inPath = ['embed', 'shorts', 'live'].includes(path[0] ?? '')
    return youtube(inPath ? path[1] : link.searchParams.get('v'))
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const at = path.findIndex((part) => /^\d+$/.test(part))
    if (at < 0) return null
    // An unlisted video needs the key that follows its number, or that `h` carries.
    const key = path[at + 1] ?? link.searchParams.get('h')
    const suffix = key && /^[0-9a-f]+$/i.test(key) ? `/${key}` : ''
    return { provider: 'vimeo', url: `https://vimeo.com/${path[at]}${suffix}` }
  }
  return VIDEO_FILE.test(link.pathname) ? { provider: 'file', url: link.href } : null
}

function youtube(id: string | null | undefined): VideoSource | null {
  if (!id || !YOUTUBE_ID.test(id)) return null
  return { provider: 'youtube', url: `https://www.youtube.com/watch?v=${id}` }
}

/** An `https:` address, or null. Anything less would be blocked on a secure page. */
export function webAddress(typed: string): URL | null {
  const link = URL.canParse(typed.trim()) ? new URL(typed.trim()) : null
  return link?.protocol === 'https:' && !link.username ? link : null
}
