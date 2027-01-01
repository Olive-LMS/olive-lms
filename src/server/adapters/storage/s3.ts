import { Readable } from 'node:stream'
import type { ReadableStream as NodeStream } from 'node:stream/web'
import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import type { ObjectStorage } from '../types'
import { webStream } from './web-stream'

export type S3Settings = {
  bucket: string
  region: string
  /** Left out for Amazon S3 itself. */
  endpoint?: string
  accessKeyId: string
  secretAccessKey: string
}

/** A bucket on Amazon S3 or anything that speaks its protocol. */
export function createS3Storage(settings: S3Settings): ObjectStorage {
  const { bucket: Bucket, region, endpoint, accessKeyId, secretAccessKey } = settings
  const client = new S3Client({
    region,
    endpoint,
    // Other services are usually reached by one address and not one per bucket.
    forcePathStyle: endpoint !== undefined,
    credentials: { accessKeyId, secretAccessKey },
  })
  return {
    async put(Key, body, ContentLength, ContentType) {
      // The client wraps what it is given in streams of its own, and a failure
      // in one of those reaches nobody and ends the process. So a body that
      // fails stops the request first, and then only ends.
      const stop = new AbortController()
      async function* bytes() {
        try {
          yield* Readable.fromWeb(body as NodeStream)
        } catch (error) {
          stop.abort(error)
        }
      }
      const Body = Readable.from(bytes(), { objectMode: false })
      await client.send(new PutObjectCommand({ Bucket, Key, Body, ContentLength, ContentType }), {
        abortSignal: stop.signal,
      })
    },
    async get(Key, range) {
      const Range = range && `bytes=${range.start}-${range.end}`
      try {
        const { Body } = await client.send(new GetObjectCommand({ Bucket, Key, Range }))
        return webStream(Body as Readable)
      } catch (error) {
        if (error instanceof NoSuchKey) return null
        throw error
      }
    },
    async delete(Key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key }))
    },
  }
}
