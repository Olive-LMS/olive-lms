import type { Readable } from 'node:stream'

/**
 * A stored file as the web stream a response is made of. Cancelling it, which
 * is what happens when a browser goes away, closes the file or connection
 * behind it.
 *
 * `Readable.toWeb` is not safe for this. When it is cancelled just after it was
 * asked for more, it still hands over what the stream had read ahead, and that
 * throws where nothing can catch it. Here the bytes are only ever taken inside
 * `pull`, whose failures after a cancel are ignored.
 */
export function webStream(body: Readable): ReadableStream<Uint8Array> {
  const chunks: AsyncIterator<Uint8Array> = body[Symbol.asyncIterator]()
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        const { done, value } = await chunks.next()
        if (done) controller.close()
        else controller.enqueue(value)
      },
      // Not `chunks.return()`, which waits for a read that is under way.
      cancel: () => void body.destroy(),
    },
    new ByteLengthQueuingStrategy({ highWaterMark: body.readableHighWaterMark }),
  )
}
