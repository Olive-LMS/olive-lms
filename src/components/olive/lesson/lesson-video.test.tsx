import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LessonVideo } from './lesson-video'
import { NoteComposer } from './note-composer'
import { TranscriptPanel } from './transcript-panel'
import { LessonVideoProvider } from './video-context'

const savePosition = vi.hoisted(() => vi.fn(async (_state: object, _form: FormData) => ({})))
vi.mock('@/server/learning/lesson-actions', () => ({ savePosition, addNote: vi.fn() }))

/** Stands in for another site's player, which would fetch itself from that site. */
const site = vi.hoisted(() => () => ({
  default: ({ config: _, ...props }: React.ComponentProps<'video'> & { config?: object }) => (
    <video data-testid="site" {...props} />
  ),
}))
vi.mock('youtube-video-element/react', site)
vi.mock('vimeo-video-element/react', site)

const cues = [{ id: 'c1', atSeconds: 62, timeLabel: '01:02', text: 'Archetypes' }]
const props = {
  lessonId: 'lsn_1',
  url: '/demo/lecture.webm',
  title: 'Lecture',
  durationSeconds: 4680,
  cues,
}

/** jsdom has the element and none of the playback, so a test says what the video did. */
function load(container: HTMLElement, duration = 4680) {
  const video = container.querySelector('video')!
  Object.defineProperty(video, 'duration', { value: duration, configurable: true })
  Object.defineProperty(video, 'readyState', { value: 4, configurable: true })
  fireEvent.loadedMetadata(video)
  return video
}
const playTo = (video: HTMLVideoElement, seconds: number) => {
  video.currentTime = seconds
  fireEvent.timeUpdate(video)
}
const saved = () => savePosition.mock.calls.map(([, form]) => form.get('seconds'))

beforeEach(() => savePosition.mockClear())

describe('LessonVideo', () => {
  it('starts from the saved place', () => {
    const { container } = render(<LessonVideo {...props} startAt={1638} />)
    expect(load(container).currentTime).toBe(1638)
  })

  it('starts over for someone who had reached the end', () => {
    const { container } = render(<LessonVideo {...props} startAt={4679} />)
    expect(load(container).currentTime).toBe(0)
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '0')
  })

  it('believes the video about its length', () => {
    const { container } = render(<LessonVideo {...props} />)
    load(container, 100)
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuemax', '100')
  })

  it('saves the place now and then, on pause, and on leaving', () => {
    const { container, unmount } = render(<LessonVideo {...props} startAt={100} />)
    const video = load(container)
    playTo(video, 101)
    playTo(video, 114)
    expect(saved()).toEqual([])
    playTo(video, 115)
    expect(saved()).toEqual(['115'])
    playTo(video, 118)
    fireEvent.pause(video)
    expect(saved()).toEqual(['115', '118'])
    playTo(video, 120)
    unmount()
    expect(saved()).toEqual(['115', '118', '120'])
  })

  it('saves nothing for someone only looking', () => {
    const { container, unmount } = render(<LessonVideo {...props} lessonId={undefined} />)
    playTo(load(container), 500)
    unmount()
    expect(saved()).toEqual([])
  })

  it('says so when the video cannot be loaded', () => {
    const { container } = render(<LessonVideo {...props} />)
    fireEvent.error(container.querySelector('video')!)
    expect(screen.getByRole('alert')).toHaveTextContent('couldn’t be loaded')
  })

  it('offers captions only where there is a transcript', () => {
    const { rerender } = render(<LessonVideo {...props} />)
    expect(screen.getByRole('button', { name: 'Captions' })).toBeInTheDocument()
    rerender(<LessonVideo {...props} cues={[]} />)
    expect(screen.queryByRole('button', { name: 'Captions' })).toBeNull()
  })

  it('leaves another site’s player its own controls', () => {
    render(<LessonVideo {...props} url="https://vimeo.com/76979871" />)
    expect(screen.queryByRole('slider')).toBeNull()
    expect(screen.queryByTestId('video-stage-centre-play')).toBeNull()
  })

  it('opens YouTube at the saved place, and does not mistake its silence for the start', async () => {
    const url = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ'
    const { container, unmount } = render(<LessonVideo {...props} url={url} startAt={1638} />)
    expect(await screen.findByTestId('site')).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/watch?v=aqz-KE-bpKQ&t=1638s',
    )
    const video = load(container)
    expect(video.currentTime).toBe(0)
    playTo(video, 0)
    unmount()
    expect(saved()).toEqual([])
  })

  it('keeps the saved place when neither the lesson nor the site gives a length', async () => {
    const url = 'https://vimeo.com/76979871'
    const { container } = render(
      <LessonVideo {...props} url={url} durationSeconds={0} startAt={30} />,
    )
    await screen.findByTestId('site')
    expect(load(container, NaN).currentTime).toBe(30)
  })

  it('is reached by the transcript and by a new note', async () => {
    const { container } = render(
      <LessonVideoProvider>
        <LessonVideo {...props} />
        <TranscriptPanel cues={cues} />
        <NoteComposer lessonId="lsn_1" hasVideo />
      </LessonVideoProvider>,
    )
    const video = load(container)
    // With no stylesheet the hidden "Play from " is inline, and the name is read
    // without the space that ends it.
    await userEvent.click(screen.getByRole('button', { name: /^Play from ?01:02$/ }))
    expect(video.currentTime).toBe(62)

    // The note belongs to where the writing began, not where it was finished.
    await userEvent.type(screen.getByLabelText('New note'), 'A')
    await userEvent.click(document.body)
    expect(screen.getByLabelText('New note')).not.toHaveFocus()
    playTo(video, 90)
    await userEvent.type(screen.getByLabelText('New note'), 'B')
    expect(container.querySelector('input[name=atSeconds]')).toHaveValue('62')
  })
})
