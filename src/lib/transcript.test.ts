import { describe, expect, it } from 'vitest'
import { formatTranscript, parseTranscript, toCaptions } from './transcript'

describe('parseTranscript', () => {
  it('reads lines that begin with a time, in time order', () => {
    expect(parseTranscript('1:05 Second\nand more of it\n\n[0:12] First\n1:02:03 Last')).toEqual([
      { atSeconds: 12, text: 'First' },
      { atSeconds: 65, text: 'Second and more of it' },
      { atSeconds: 3723, text: 'Last' },
    ])
  })

  it('reads a WebVTT file, leaving out what is not spoken', () => {
    const vtt = [
      'WEBVTT - Lecture',
      '',
      'NOTE 0:01 not this',
      '',
      'intro',
      '00:12.500 --> 00:15.000 align:start',
      '<v Maya>Welcome</v> back',
      'to the unit.',
      '',
      '01:00:01.000 --> 01:00:04.000',
      'Goodbye.',
    ].join('\r\n')
    expect(parseTranscript(vtt)).toEqual([
      { atSeconds: 12, text: 'Welcome back to the unit.' },
      { atSeconds: 3601, text: 'Goodbye.' },
    ])
  })

  it('reads an SRT file', () => {
    expect(parseTranscript('1\n00:00:12,500 --> 00:00:15,000\nWelcome.')).toEqual([
      { atSeconds: 12, text: 'Welcome.' },
    ])
  })

  it('tells an empty transcript from one it cannot read', () => {
    expect(parseTranscript('  \n ')).toEqual([])
    expect(parseTranscript('Welcome back.')).toBeNull()
    expect(parseTranscript('WEBVTT\n\nx --> y')).toBeNull()
  })

  it('reads back what the form is filled with', () => {
    const cues = [
      { atSeconds: 0, text: 'One' },
      { atSeconds: 3723, text: 'Two' },
    ]
    expect(parseTranscript(formatTranscript(cues))).toEqual(cues)
  })
})

describe('toCaptions', () => {
  it('shows each line until the next, and escapes what would read as markup', () => {
    const cues = [
      { atSeconds: 5, text: 'If a < b & c' },
      { atSeconds: 3700, text: 'End' },
    ]
    expect(toCaptions(cues, 3710)).toBe(
      [
        'WEBVTT',
        '00:00:05.000 --> 01:01:40.000\nIf a &lt; b &amp; c',
        '01:01:40.000 --> 01:01:50.000\nEnd',
      ].join('\n\n'),
    )
  })
})
