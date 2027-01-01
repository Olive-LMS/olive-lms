// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { files } from '@/db/schema'
import type { StoredFile } from '@/server/files/files'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { uploadFile } from './files'
import type { Actor, MessageKey, MessageValues, Result } from './operation'

vi.mock('@/db/client', () => import('@/test/db'))
vi.mock('@/lib/env', () => ({ getEnv: () => ({ UPLOAD_MAX_MB: 3 }) }))

const kept = vi.hoisted(() => new Map<string, string>())
vi.mock('@/server/adapters/storage', () => ({
  getStorage: () => ({
    put: async (key: string, body: ReadableStream) =>
      void kept.set(key, await new Response(body).text()),
    delete: async (key: string) => void kept.delete(key),
  }),
}))

const NOW = '2026-05-20T10:07:31.000Z'
const DAY_BEFORE = '2026-05-19T10:07:30.000Z'
const ofInstitution = { ownerKind: 'institution' } as const
const ofPerson = (personId: string) => ({ ownerKind: 'person', personId }) as const

type Input = Parameters<typeof uploadFile>[1]
let people: Actor[]
const upload = (owner: Input['owner'], as: string, input: Partial<Input> = {}, now = NOW) =>
  uploadFile(
    people.find((p) => p.id === as)!,
    {
      owner,
      name: 'C:\\Pictures\\me.png',
      contentType: 'image/png',
      size: 9,
      body: new Blob(['a picture']).stream(),
      ...input,
    },
    now,
  )
const written = (result: Result<StoredFile>): StoredFile => {
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.refusal)}`)
  return result.value
}
const everyFile = () => getDb().select().from(files)

beforeAll(migrateDatabase)
beforeEach(async () => {
  kept.clear()
  await emptyDatabase()
  await loadDemo(getDb())
  people = await getDb().query.users.findMany()
})

describe('uploading a file', () => {
  it('keeps it for the person, at the moment it was given', async () => {
    const file = written(await upload(ofPerson('usr_carl'), 'usr_carl'))
    expect(file).toEqual({
      id: file.id,
      orgId: people[0]!.orgId,
      ownerKind: 'person',
      courseId: null,
      personId: 'usr_carl',
      uploadedBy: 'usr_carl',
      name: 'me.png',
      contentType: 'image/png',
      size: 9,
      createdAt: NOW,
    })
    expect(await everyFile()).toEqual([file])
    expect([...kept]).toEqual([[file.id, 'a picture']])
  })

  it('keeps it for the institution', async () => {
    const file = written(await upload(ofInstitution, 'usr_tomas', { contentType: '' }))
    expect(file).toMatchObject({
      ownerKind: 'institution',
      courseId: null,
      personId: null,
      uploadedBy: 'usr_tomas',
      contentType: 'application/octet-stream',
    })
  })

  it.each([
    ['a student, for another', ofPerson('usr_carl'), 'usr_donna'],
    ['an administrator, for somebody else', ofPerson('usr_carl'), 'usr_tomas'],
    ['anybody, for nobody', ofPerson('usr_none'), 'usr_tomas'],
    ['a student, for the institution', ofInstitution, 'usr_donna'],
    ['an educator, for the institution', ofInstitution, 'usr_maya'],
  ])('is not for %s', async (_, owner, as) => {
    // Refused before the rest is looked at.
    const result = await upload(owner, as, { name: '' })
    expect(result).toEqual({ ok: false, refusal: { code: 'not_found' } })
    expect(await everyFile()).toEqual([])
    expect(kept.size).toBe(0)
  })

  const wrong: [string, Partial<Input>, MessageKey, MessageValues?][] = [
    ['no name', { name: ' \t' }, 'form.file.noName'],
    ['nothing in it', { size: 0 }, 'form.file.empty'],
    ['no size that makes sense', { size: NaN }, 'form.file.empty'],
    ['too much in it', { size: 3_000_001 }, 'form.file.tooLarge', { limit: 3 }],
  ]
  it.each(wrong)('refuses one with %s', async (_, input, message, values) => {
    expect(await upload(ofPerson('usr_carl'), 'usr_carl', input)).toEqual({
      ok: false,
      refusal: { code: 'invalid', message, values },
    })
    expect(await everyFile()).toEqual([])
  })

  it('takes one of exactly the largest size', async () => {
    expect((await upload(ofInstitution, 'usr_tomas', { size: 3_000_000 })).ok).toBe(true)
  })

  it('stops someone who only ever uploads, until what they left is a day old', async () => {
    const waiting = (createdAt: string) => ({
      orgId: people[0]!.orgId,
      ...ofPerson('usr_carl'),
      uploadedBy: 'usr_carl',
      name: 'a.png',
      contentType: 'image/png',
      size: 1,
      createdAt,
    })
    await getDb()
      .insert(files)
      .values(Array.from({ length: 50 }, () => waiting('2026-05-19T10:07:32.000Z')))
    expect(await upload(ofPerson('usr_carl'), 'usr_carl')).toEqual({
      ok: false,
      refusal: { code: 'conflict', message: 'form.file.tooManyWaiting' },
    })
    expect(await everyFile()).toHaveLength(50)

    await getDb().update(files).set({ createdAt: DAY_BEFORE })
    const file = written(await upload(ofPerson('usr_carl'), 'usr_carl'))
    expect(await everyFile()).toEqual([file])
  })

  it('clears up what others left, of the same kind', async () => {
    written(await upload(ofPerson('usr_donna'), 'usr_donna', {}, DAY_BEFORE))
    const logo = written(await upload(ofInstitution, 'usr_tomas', {}, DAY_BEFORE))
    const his = written(await upload(ofPerson('usr_carl'), 'usr_carl'))
    expect([...kept.keys()].sort()).toEqual([logo.id, his.id].sort())
    const next = written(await upload(ofInstitution, 'usr_tomas'))
    expect([...kept.keys()].sort()).toEqual([his.id, next.id].sort())
  })
})
