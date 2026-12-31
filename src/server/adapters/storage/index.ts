import { getEnv, type Env } from '@/lib/env'
import type { ObjectStorage } from '../types'
import { createDiskStorage } from './disk'
import { createS3Storage } from './s3'

/**
 * Passes a stream on, and fails it when it does not hold `size` bytes. A
 * connection that drops can look like a stream that ended.
 */
function exactly(size: number, body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  let seen = 0
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        seen += chunk.byteLength
        if (seen > size) controller.error(new Error('The upload is longer than it said'))
        else controller.enqueue(chunk)
      },
      flush(controller) {
        if (seen < size) controller.error(new Error('The upload ended early'))
      },
    }),
  )
}

/** Every key becomes part of a path or an address, so none may lead out of its folder. */
function guarded(storage: ObjectStorage): ObjectStorage {
  const checked = (key: string) => {
    if (!/^[\w-]+$/.test(key)) throw new Error(`Not a storage key: ${key}`)
    return key
  }
  return {
    put: async (key, body, size, contentType) =>
      storage.put(checked(key), exactly(size, body), size, contentType),
    get: async (key, range) => storage.get(checked(key), range),
    delete: async (key) => storage.delete(checked(key)),
  }
}

export function createStorage(env: Env): ObjectStorage {
  switch (env.STORAGE_PROVIDER) {
    case 'disk':
      return guarded(createDiskStorage(env.STORAGE_DIR))
    case 's3':
      return guarded(
        createS3Storage({
          // `parseEnv` refuses an s3 environment without these three.
          bucket: env.S3_BUCKET!,
          accessKeyId: env.S3_ACCESS_KEY_ID!,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
          region: env.S3_REGION,
          endpoint: env.S3_ENDPOINT,
        }),
      )
  }
}

let storage: ObjectStorage | undefined

/** This server's file storage. */
export const getStorage = (): ObjectStorage => (storage ??= createStorage(getEnv()))
