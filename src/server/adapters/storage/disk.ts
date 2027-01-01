import { createWriteStream } from 'node:fs'
import { mkdir, open, rename, rm } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as NodeStream } from 'node:stream/web'
import type { ObjectStorage } from '../types'
import { webStream } from './web-stream'

/** Files in a folder on this server, one per key. */
export function createDiskStorage(folder: string): ObjectStorage {
  const at = (key: string) => path.join(folder, key)
  return {
    async put(key, body) {
      await mkdir(folder, { recursive: true })
      // Written beside its final name and moved there whole, so a dropped
      // connection never leaves half a file where a whole one is expected.
      const partial = `${at(key)}.part`
      try {
        await pipeline(Readable.fromWeb(body as NodeStream), createWriteStream(partial))
        await rename(partial, at(key))
      } catch (error) {
        await rm(partial, { force: true })
        throw error
      }
    },
    async get(key, range) {
      try {
        // Opened first, so a missing file is known before anything is sent.
        const file = await open(at(key))
        return webStream(file.createReadStream(range))
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
        throw error
      }
    },
    delete: (key) => rm(at(key), { force: true }),
  }
}
