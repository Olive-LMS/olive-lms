import { and, eq, exists, inArray, lt, not } from 'drizzle-orm'
import { getDb, type Database } from '@/db/client'
import { files, lessonBlocks, submissionFiles } from '@/db/schema'
import { getJobQueue } from '@/server/adapters/jobs'
import { getStorage } from '@/server/adapters/storage'
import type { CurrentUser } from '@/server/auth/current-user'
import { isEnrolled, openLesson } from '@/server/queries/enrollment'
import { taughtCourses } from '@/server/queries/taught-courses'

export type StoredFile = typeof files.$inferSelect

/** What a file belongs to, under the names of its columns. */
export type FileOwner =
  | { ownerKind: 'course'; courseId: string }
  | { ownerKind: 'person'; personId: string }
  /** The institution of whoever is asking. */
  | { ownerKind: 'institution' }

/** How many uploads someone may have waiting that are not part of anything yet. */
const MAX_WAITING = 50

/** How long a file may be part of nothing: enough to finish the form it was uploaded for. */
const WAITING_MS = 24 * 60 * 60 * 1000

/** A file nothing refers to: its form was never sent, or what it was in is gone. */
const unclaimed = () => {
  const db = getDb()
  return and(
    not(exists(db.select().from(lessonBlocks).where(eq(lessonBlocks.fileId, files.id)))),
    not(exists(db.select().from(submissionFiles).where(eq(submissionFiles.fileId, files.id)))),
  )
}

const teaches = async (user: Asker, courseId: string) =>
  (await taughtCourses(user)).some((c) => c.id === courseId)

type Asker = Pick<CurrentUser, 'id' | 'orgId' | 'role'>

/**
 * Whether someone may upload a file for this owner. For a course, the people in
 * it and whoever runs it; for a person, only themselves; for the institution, an
 * administrator.
 */
export async function mayUpload(user: Asker, owner: FileOwner): Promise<boolean> {
  switch (owner.ownerKind) {
    case 'course':
      return (await isEnrolled(user.id, owner.courseId)) || (await teaches(user, owner.courseId))
    case 'person':
      return owner.personId === user.id
    case 'institution':
      return user.role === 'admin'
  }
}

/**
 * The name a file is offered under. Only the last part of a path, without the
 * characters that would break a header or a file system.
 */
export function cleanName(typed: string): string {
  const name = typed
    .split(/[/\\]/)
    .at(-1)!
    .replace(/[\u0000-\u001f\u007f"<>:|?*]/g, '')
    .trim()
  if (name.length <= 200) return name || 'file'
  const extension = /\.\w{1,10}$/.exec(name)?.[0] ?? ''
  return name.slice(0, 200 - extension.length) + extension
}

/**
 * Keeps an upload, or returns null when this person has too many waiting
 * already. Whoever calls this has asked `mayUpload` about the owner.
 */
export async function storeFile(
  user: Pick<CurrentUser, 'id' | 'orgId'>,
  upload: {
    owner: FileOwner
    name: string
    contentType: string
    size: number
    body: ReadableStream<Uint8Array>
  },
  now: string,
): Promise<StoredFile | null> {
  const db = getDb()
  const waiting = await db.$count(files, and(eq(files.uploadedBy, user.id), unclaimed()))
  if (waiting >= MAX_WAITING) return null

  const { owner, body, name, ...facts } = upload
  // Recorded first. A file with no record would never be found again, while a
  // record whose upload failed is removed here or by the next sweep.
  const file = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(files)
      .values({
        ...owner,
        ...facts,
        orgId: user.orgId,
        uploadedBy: user.id,
        name: cleanName(name),
        createdAt: now,
      })
      .returning()
    // People are swept together, because somebody who uploads one picture may
    // never upload again.
    const input = owner.ownerKind === 'person' ? ({ ownerKind: 'person' } as const) : owner
    await getJobQueue().enqueue(tx, { kind: 'sweepFiles', actor: user, input })
    return row!
  })
  try {
    await getStorage().put(file.id, body, file.size, file.contentType)
  } catch (error) {
    await db.delete(files).where(eq(files.id, file.id))
    throw error
  }
  return file
}

/**
 * A file this person may read, or null. Whoever uploaded it always may. Beyond
 * that it depends on what the file belongs to:
 *
 * - a course: the people running it, and for a file in a lesson, anyone who
 *   could open that lesson at `now`;
 * - a person: that person, and nobody else, administrators included;
 * - the institution: everyone who is signed in there.
 */
export async function readableFile(
  user: CurrentUser,
  fileId: string,
  now: string,
): Promise<StoredFile | null> {
  const db = getDb()
  const [file] = await db
    .select()
    .from(files)
    .where(and(eq(files.id, fileId), eq(files.orgId, user.orgId)))
  if (!file) return null
  if (file.uploadedBy === user.id || file.ownerKind === 'institution') return file
  if (file.ownerKind === 'person') return file.personId === user.id ? file : null
  if (await teaches(user, file.courseId!)) return file
  const [block] = await db.select().from(lessonBlocks).where(eq(lessonBlocks.fileId, fileId))
  return block && (await openLesson(user, block.lessonId, now)) ? file : null
}

/** The files of one owner, or of every person when none is named. */
const ownedBy = (orgId: string, owner: FileOwner | { ownerKind: 'person' }) =>
  and(
    eq(files.orgId, orgId),
    eq(files.ownerKind, owner.ownerKind),
    'courseId' in owner ? eq(files.courseId, owner.courseId) : undefined,
    'personId' in owner ? eq(files.personId, owner.personId) : undefined,
  )

/**
 * The files a form names, provided this person uploaded every one of them for
 * this owner and none is part of anything yet. Null otherwise.
 */
export async function claimFiles(
  tx: Database,
  user: Pick<CurrentUser, 'id' | 'orgId'>,
  owner: FileOwner,
  ids: readonly string[],
): Promise<StoredFile[] | null> {
  if (ids.length === 0) return []
  const found = await tx
    .select()
    .from(files)
    .where(
      and(
        inArray(files.id, [...ids]),
        eq(files.uploadedBy, user.id),
        ownedBy(user.orgId, owner),
        unclaimed(),
      ),
    )
    // Held so that `sweepFiles` cannot remove one before it is claimed.
    .for('update')
  return found.length === ids.length ? found : null
}

/**
 * Removes this owner's files that have been part of nothing for a day, or those
 * of every person in the institution when `owner` names none.
 */
export async function sweepFiles(
  user: Pick<CurrentUser, 'orgId'>,
  owner: FileOwner | { ownerKind: 'person' },
  now: string,
): Promise<void> {
  const db = getDb()
  const old = lt(files.createdAt, new Date(Date.parse(now) - WAITING_MS).toISOString())
  const stale = await db
    .select({ id: files.id })
    .from(files)
    .where(and(ownedBy(user.orgId, owner), old, unclaimed()))
  for (const { id } of stale) {
    const gone = await db.transaction(async (tx) => {
      // Held first and asked about second, so a form claiming this file at the
      // same moment is either seen here or finds the file gone.
      await tx.select().from(files).where(eq(files.id, id)).for('update')
      return tx
        .delete(files)
        .where(and(eq(files.id, id), unclaimed()))
        .returning()
    })
    if (gone.length > 0) await getStorage().delete(id)
  }
}
