import { z } from 'zod'
import { getEnv } from '@/lib/env'
import {
  mayUpload,
  storeFile,
  sweepFiles,
  type FileOwner,
  type StoredFile,
} from '@/server/files/files'
import { invalid, ok, refused, type Actor, type MessageKey, type Result } from './operation'

const EMPTY = 'form.file.empty' satisfies MessageKey

const facts = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'form.file.noName' satisfies MessageKey),
  contentType: z.string().transform((typed) => typed || 'application/octet-stream'),
  /** In bytes. */
  size: z.number(EMPTY).int(EMPTY).min(1, EMPTY),
})

type NotACourse = Exclude<FileOwner, { ownerKind: 'course' }>

/**
 * Keeps a file for a person or the institution, part of nothing until whatever
 * it was uploaded for claims it. `POST /api/files` does the same for a course.
 */
export async function uploadFile(
  actor: Actor,
  input: z.input<typeof facts> & { owner: NotACourse; body: ReadableStream<Uint8Array> },
  now: string,
): Promise<Result<StoredFile>> {
  const allowed = await mayUpload(actor, input.owner)
  if (!allowed) return refused({ code: 'not_found' })
  const parsed = facts.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const limit = getEnv().UPLOAD_MAX_MB
  if (parsed.data.size > limit * 1_000_000) {
    return refused({
      code: 'invalid',
      message: 'form.file.tooLarge' satisfies MessageKey,
      values: { limit },
    })
  }

  // Before keeping it, so that what was abandoned days ago does not count as waiting.
  const { owner, body } = input
  await sweepFiles(actor, owner.ownerKind === 'person' ? { ownerKind: 'person' } : owner, now)
  const file = await storeFile(actor, { owner, body, ...parsed.data }, now)
  return file
    ? ok(file)
    : refused({ code: 'conflict', message: 'form.file.tooManyWaiting' satisfies MessageKey })
}
