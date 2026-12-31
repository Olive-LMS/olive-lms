/**
 * Reads a length typed as minutes (`12`), or as `12:30` or `1:02:30`, into
 * seconds. Null when it is none of those.
 */
export function parseLength(typed: string): number | null {
  const text = typed.trim()
  if (/^\d{1,3}$/.test(text)) return Number(text) * 60
  const match = /^(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)$/.exec(text)
  if (!match) return null
  const [, hours = '0', minutes, seconds] = match
  if (match[1] !== undefined && Number(minutes) > 59) return null
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)
}
