import type { ByteRange } from '@/server/adapters/types'

/**
 * What a `Range` header asks of a file of `size` bytes: one part of it,
 * `unsatisfiable` when that part lies wholly past the end, or null for the
 * whole file. A header that asks for several parts, or that cannot be read,
 * gets the whole file, which HTTP allows.
 */
export function byteRange(header: string | null, size: number): ByteRange | 'unsatisfiable' | null {
  const [, first, last] = /^bytes=(\d*)-(\d*)$/i.exec(header?.trim() ?? '') ?? []
  if (first === undefined || last === undefined || (!first && !last)) return null

  // With no first position, the number after the dash counts back from the end.
  if (!first) {
    const length = Math.min(Number(last), size)
    return length > 0 ? { start: size - length, end: size - 1 } : 'unsatisfiable'
  }
  const start = Number(first)
  const end = last ? Number(last) : Infinity
  if (end < start) return null
  return start < size ? { start, end: Math.min(end, size - 1) } : 'unsatisfiable'
}
