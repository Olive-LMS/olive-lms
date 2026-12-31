import { formatClock } from './format'

export type Cue = { atSeconds: number; text: string }

const TIME = String.raw`(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)(?:[.,]\d+)?`
const CAPTION_TIMING = new RegExp(String.raw`^\s*${TIME}\s+-->`)
const TIMED_LINE = new RegExp(String.raw`^\s*\[?${TIME}\]?\s+(\S.*)$`)

const seconds = (match: RegExpExecArray) =>
  Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3])

/**
 * Reads a transcript, from either a caption file's contents (WebVTT or SRT)
 * or lines that each begin with a time, like `1:05 Welcome back`. A line with
 * no time continues the one before it. Null when there is no first time to
 * start from.
 */
export function parseTranscript(typed: string): Cue[] | null {
  const text = typed.replace(/\r\n?/g, '\n').trim()
  if (text === '') return []
  const cues = text.includes('-->') ? fromCaptions(text) : fromLines(text)
  return cues && cues.length > 0 ? cues.sort((a, b) => a.atSeconds - b.atSeconds) : null
}

function fromCaptions(text: string): Cue[] {
  const cues: Cue[] = []
  // A chunk with no timing is a header, a comment or a style, and is not spoken.
  for (const chunk of text.split(/\n\s*\n/)) {
    const lines = chunk.split('\n')
    const at = lines.findIndex((line) => CAPTION_TIMING.test(line))
    if (at < 0) continue
    const spoken = lines
      .slice(at + 1)
      .join(' ')
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (spoken) cues.push({ atSeconds: seconds(CAPTION_TIMING.exec(lines[at]!)!), text: spoken })
  }
  return cues
}

function fromLines(text: string): Cue[] | null {
  const cues: Cue[] = []
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue
    const match = TIMED_LINE.exec(line)
    if (match) cues.push({ atSeconds: seconds(match), text: match[4]!.trim() })
    else if (cues.length > 0) cues.at(-1)!.text += ` ${line.trim()}`
    else return null
  }
  return cues
}

/** The transcript as lines `parseTranscript` reads back. */
export const formatTranscript = (cues: readonly Cue[]): string =>
  cues.map((cue) => `${formatClock(cue.atSeconds)} ${cue.text}`).join('\n')

/** The transcript as a caption track. Each line stays up until the next one. */
export function toCaptions(cues: readonly Cue[], durationSeconds: number): string {
  const time = (at: number) => {
    const two = (n: number) => String(n).padStart(2, '0')
    return `${two(Math.floor(at / 3600))}:${two(Math.floor(at / 60) % 60)}:${two(at % 60)}.000`
  }
  const lines = cues.map((cue, i) => {
    const until = cues[i + 1]?.atSeconds ?? Math.max(durationSeconds, cue.atSeconds + 5)
    // `&` and `<` begin an escape and a tag in a caption file.
    const text = cue.text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    return `${time(cue.atSeconds)} --> ${time(until)}\n${text}`
  })
  return ['WEBVTT', ...lines].join('\n\n')
}
