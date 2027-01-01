/** Pictures a browser can show without running anything inside them, which rules out SVG. */
export const IMAGE_TYPES: readonly string[] = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
]

/** The most files one hand-in can hold. */
export const MAX_FILES = 20

/** What a form and a page know about an uploaded file. */
export type FileView = { id: string; name: string; size: number }

export const fileHref = (fileId: string): string => `/api/files/${fileId}`

/** What the message `common.fileSize` says in words: `840 bytes`, `12 KB`, `3.4 MB`. */
export function fileSize(bytes: number): {
  unit: 'byte' | 'kilobyte' | 'megabyte'
  value: number
} {
  if (bytes < 1000) return { unit: 'byte', value: bytes }
  const kilobytes = Math.round(bytes / 1000)
  if (kilobytes < 1000) return { unit: 'kilobyte', value: kilobytes }
  return { unit: 'megabyte', value: Number((bytes / 1_000_000).toFixed(1)) }
}
