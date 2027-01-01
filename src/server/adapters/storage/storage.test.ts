// @vitest-environment node
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { CreateBucketCommand, DeleteBucketCommand, S3Client } from '@aws-sdk/client-s3'
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from 'vitest'
import { parseEnv } from '@/lib/env'
import type { ByteRange, ObjectStorage } from '../types'
import { createStorage } from './index'

/**
 * One suite for every kind of storage, against the real thing and not a mock
 * of it. The bucket needs a server: `docker compose up -d s3`, and then
 * `S3_TEST_ENDPOINT=http://localhost:9000`. The checks on a pull request
 * always set it.
 */
const ENDPOINT = process.env.S3_TEST_ENDPOINT
const folder = await mkdtemp(path.join(tmpdir(), 'olive-storage-'))
const base = {
  DATABASE_URL: 'postgres://olive:olive@localhost:5432/olive',
  APP_URL: 'http://localhost:3000',
  AUTH_SECRET: 'a-secret-of-at-least-32-characters',
  EMAIL_FROM: 'Olive <no-reply@olive.test>',
  EMAIL_PROVIDER: 'smtp',
  SMTP_URL: 'smtp://localhost:1025',
  STORAGE_DIR: folder,
}
const s3 = {
  S3_BUCKET: `olive-test-${Date.now()}`,
  S3_ENDPOINT: ENDPOINT,
  S3_ACCESS_KEY_ID: 'olive',
  S3_SECRET_ACCESS_KEY: 'olive-secret',
}

/** Bytes in several pieces, the way an upload arrives. */
function stream(bytes: Uint8Array<ArrayBuffer>, failAfter = Infinity): ReadableStream<Uint8Array> {
  let at = 0
  return new ReadableStream({
    pull(controller) {
      if (at >= failAfter) return controller.error(new Error('connection lost'))
      if (at >= bytes.length) return controller.close()
      controller.enqueue(bytes.slice(at, at + 50_000))
      at += 50_000
    },
  })
}
const read = async (storage: ObjectStorage, key: string, range?: ByteRange) => {
  const body = await storage.get(key, range)
  return body && new Uint8Array(await new Response(body).arrayBuffer())
}
const bytes = Uint8Array.from({ length: 200_000 }, (_, i) => i % 251)

afterAll(() => rm(folder, { recursive: true, force: true }))

describe.each(['disk', 's3'] as const)('%s storage', (provider) => {
  describe.skipIf(provider === 's3' && !ENDPOINT)('', () => {
    const storage = createStorage(parseEnv({ ...base, ...s3, STORAGE_PROVIDER: provider }))

    if (provider === 's3') {
      const client = new S3Client({
        region: 'us-east-1',
        endpoint: ENDPOINT,
        forcePathStyle: true,
        credentials: { accessKeyId: 'olive', secretAccessKey: 'olive-secret' },
      })
      const bucket = { Bucket: s3.S3_BUCKET }
      beforeAll(async () => void (await client.send(new CreateBucketCommand(bucket))))
      afterAll(async () => {
        await storage.delete('file_1')
        // Refused unless the bucket is empty, so this also finds a leftover.
        await client.send(new DeleteBucketCommand(bucket))
      })
    }

    it('gives back exactly what it was given', async () => {
      await storage.put('file_1', stream(bytes), bytes.length, 'image/png')
      const back = await read(storage, 'file_1')
      // Compared as one block: matching this much byte by byte is slow.
      expect(Buffer.from(back!).equals(bytes)).toBe(true)
    })

    it('gives back only the part asked for, both ends included', async () => {
      const last = bytes.length - 1
      for (const [start, end] of [
        [0, 0],
        [49_999, 50_001],
        [65_535, 131_072],
        [12_347, last],
        [last, last],
      ] as const) {
        const part = await read(storage, 'file_1', { start, end })
        const same = Buffer.from(part!).equals(bytes.subarray(start, end + 1))
        expect(same, `${start}-${end}`).toBe(true)
      }
    })

    it('survives readers who leave partway, and closes what they were reading', async () => {
      const uncaught: unknown[] = []
      const note = (error: unknown) => void uncaught.push(error)
      process.on('uncaughtException', note)
      onTestFinished(() => void process.off('uncaughtException', note))

      // Far more than is read ahead, so none of it ends before its reader leaves.
      const long = new Uint8Array(1_000_000)
      onTestFinished(() => storage.delete('file_5'))
      await storage.put('file_5', stream(long), long.length, 'video/mp4')
      const last = long.length - 1
      const ranges = [undefined, { start: 0, end: last }, { start: 1, end: last }]
      // Every file and connection this process has open.
      const open = async () => (await readdir('/dev/fd')).length
      const before = await open()
      const bodies = await Promise.all(
        [...ranges, ...ranges, ...ranges].map(async (range) => {
          const body = (await storage.get('file_5', range))!
          const reader = body.getReader()
          await reader.read()
          // Time for storage to read ahead. The reader then leaves while asking
          // for more than is queued.
          await new Promise((resolve) => setTimeout(resolve, 200))
          const asked = Array.from({ length: 4 }, () => reader.read())
          await reader.cancel(new Error('The browser went away'))
          await Promise.all(asked)
          return body
        }),
      )
      await expect.poll(open).toBeLessThanOrEqual(before)
      // Held until here, so that nothing was closed by being garbage collected.
      expect(bodies).toHaveLength(9)
      expect(uncaught).toEqual([])
    })

    it('has nothing under a key nobody used', async () => {
      expect(await storage.get('file_none')).toBeNull()
      expect(await storage.get('file_none', { start: 3, end: 9 })).toBeNull()
    })

    it('forgets what it is told to, once or twice', async () => {
      await storage.put('file_2', stream(bytes), bytes.length, 'text/plain')
      await storage.delete('file_2')
      await storage.delete('file_2')
      expect(await storage.get('file_2')).toBeNull()
    })

    it('keeps nothing of an upload that stopped partway', async () => {
      const cut = storage.put('file_3', stream(bytes, 100_000), bytes.length, 'text/plain')
      await expect(cut).rejects.toThrow()
      const short = storage.put('file_4', stream(bytes.slice(0, 9)), bytes.length, 'text/plain')
      await expect(short).rejects.toThrow()
      expect(await storage.get('file_3')).toBeNull()
      expect(await storage.get('file_4')).toBeNull()
      if (provider === 'disk') expect(await readdir(folder)).toEqual(['file_1'])
    })

    it('refuses a key that could lead somewhere else', async () => {
      for (const key of ['../secret', 'a/b', '', '.', 'a\\b']) {
        await expect(storage.get(key), key).rejects.toThrow('Not a storage key')
        await expect(storage.delete(key), key).rejects.toThrow('Not a storage key')
        await expect(storage.put(key, stream(bytes), 1, ''), key).rejects.toThrow(
          'Not a storage key',
        )
      }
    })
  })
})
