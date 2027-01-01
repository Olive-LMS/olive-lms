// @vitest-environment node
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { CreateBucketCommand, DeleteBucketCommand, S3Client } from '@aws-sdk/client-s3'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDiskStorage } from '@/server/adapters/storage/disk'
import { createS3Storage } from '@/server/adapters/storage/s3'
import type { ObjectStorage } from '@/server/adapters/types'
import { GET } from './route'

/**
 * Whether the route closes what it opened. Who may read a file, and what they
 * are sent, is in `src/server/learning/assignments.test.ts`.
 */
const now = vi.hoisted(() => ({
  storage: null as ObjectStorage | null,
  whileChecking: () => {},
}))
vi.mock('@/server/adapters/storage', () => ({ getStorage: () => now.storage }))
vi.mock('@/server/clock', () => ({ requestNow: () => '2026-05-20T10:00:00.000Z' }))
vi.mock('@/server/auth/current-user', () => ({ getCurrentUser: async () => ({ id: 'usr_1' }) }))
vi.mock('@/server/files/files', () => ({
  readableFile: async (_: unknown, id: string) => {
    now.whileChecking()
    // Every id has a row, so it is storage that says `file_none` is missing.
    return { id, name: 'pond life.mp4', contentType: 'video/mp4', size: SIZE }
  },
}))

// More than is read ahead, so a file nobody reads never closes by ending.
const SIZE = 1_000_000
const ENDPOINT = process.env.S3_TEST_ENDPOINT
const account = { accessKeyId: 'olive', secretAccessKey: 'olive-secret' }
const Bucket = `olive-test-route-${Date.now()}`
const folder = await mkdtemp(path.join(tmpdir(), 'olive-route-'))
afterAll(() => rm(folder, { recursive: true, force: true }))

/** Every file and connection this process has open. */
const open = async () => (await readdir('/dev/fd')).length

const ask = (id: string, init?: RequestInit) =>
  GET(new Request(`https://olive.example/api/files/${id}`, init), {
    params: Promise.resolve({ file: id }),
  })

describe.each(['disk', 's3'] as const)('a file in %s storage', (provider) => {
  // `src/server/adapters/storage/storage.test.ts` says how to run these.
  describe.skipIf(provider === 's3' && !ENDPOINT)('', () => {
    const storage =
      provider === 'disk'
        ? createDiskStorage(folder)
        : createS3Storage({ bucket: Bucket, region: 'us-east-1', endpoint: ENDPOINT, ...account })
    const client = new S3Client({
      region: 'us-east-1',
      endpoint: ENDPOINT,
      forcePathStyle: true,
      credentials: account,
    })

    beforeAll(async () => {
      if (provider === 's3') await client.send(new CreateBucketCommand({ Bucket }))
      await storage.put('file_1', new Blob([new Uint8Array(SIZE)]).stream(), SIZE, 'video/mp4')
    })
    afterAll(async () => {
      await storage.delete('file_1')
      if (provider === 's3') await client.send(new DeleteBucketCommand({ Bucket }))
    })
    beforeEach(() => {
      now.storage = storage
      now.whileChecking = () => {}
    })

    it('is closed again after HEAD, which answers with the headers of GET', async () => {
      const before = await open()
      const responses = await Promise.all(
        Array.from({ length: 5 }, () => ask('file_1', { method: 'HEAD' })),
      )
      await expect.poll(open).toBeLessThanOrEqual(before)

      const whole = await ask('file_1')
      await whole.body!.cancel()
      // Read last, so that nothing was closed by being garbage collected.
      for (const response of responses) {
        expect(response.status).toBe(whole.status)
        expect([...response.headers]).toEqual([...whole.headers])
        expect(await response.text()).toBe('')
      }
      expect(whole.headers.get('content-length')).toBe(String(SIZE))
      expect((await ask('file_none', { method: 'HEAD' })).status).toBe(404)
    })

    it('is closed again when the browser left while access was being checked', async () => {
      const before = await open()
      const responses = []
      for (let i = 0; i < 5; i++) {
        const browser = new AbortController()
        now.whileChecking = () => browser.abort()
        responses.push(await ask('file_1', { signal: browser.signal }))
      }
      await expect.poll(open).toBeLessThanOrEqual(before)
      expect(responses).toHaveLength(5)
    })
  })
})
