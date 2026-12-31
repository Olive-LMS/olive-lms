import { describe, expect, it } from 'vitest'
import { parseVideoLink, webAddress } from './video-link'

const WATCH = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'

describe('parseVideoLink', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1&si=track', WATCH],
    ['https://youtu.be/dQw4w9WgXcQ?t=30', WATCH],
    ['https://m.youtube.com/shorts/dQw4w9WgXcQ', WATCH],
    ['https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', WATCH],
    ['https://vimeo.com/76979871', 'https://vimeo.com/76979871'],
    ['https://vimeo.com/channels/staffpicks/76979871', 'https://vimeo.com/76979871'],
    // Without its key, an unlisted video does not play.
    ['https://vimeo.com/76979871/abcdef1234', 'https://vimeo.com/76979871/abcdef1234'],
    [
      'https://player.vimeo.com/video/76979871?h=abcdef1234',
      'https://vimeo.com/76979871/abcdef1234',
    ],
    [
      'https://cdn.example.com/a/lecture.MP4?token=x',
      'https://cdn.example.com/a/lecture.MP4?token=x',
    ],
    ['/demo/lecture.webm', '/demo/lecture.webm'],
  ])('reads %s', (typed, url) => {
    expect(parseVideoLink(typed)?.url).toBe(url)
  })

  it.each([
    '',
    'lecture.mp4',
    'http://cdn.example.com/lecture.mp4',
    'https://example.com/a-page',
    'https://www.youtube.com/@channel',
    'https://www.youtube.com/watch?v=short',
    'https://notyoutube.com/watch?v=dQw4w9WgXcQ',
    'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ',
    'https://vimeo.com/about',
    '//evil.example/lecture.mp4',
    '/\\evil.example/lecture.mp4',
    'javascript:alert(1)//.mp4',
    'data:video/mp4,x.mp4',
  ])('refuses %j', (typed) => {
    expect(parseVideoLink(typed)).toBeNull()
  })

  it('reads back every link it returns, so a saved block can be saved again', () => {
    for (const link of [WATCH, 'https://vimeo.com/1/ab', '/demo/a.webm']) {
      expect(parseVideoLink(parseVideoLink(link)!.url)).toEqual(parseVideoLink(link))
    }
  })
})

describe('webAddress', () => {
  it('takes only https, with no sign-in details in it', () => {
    expect(webAddress(' https://example.com/x ')?.href).toBe('https://example.com/x')
    for (const bad of ['http://example.com', 'https://bank.example@evil.example', 'example.com']) {
      expect(webAddress(bad), bad).toBeNull()
    }
  })
})
