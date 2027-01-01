import { and, eq, exists, inArray, not, sql } from 'drizzle-orm'
import { getDb, type Database } from '@/db/client'
import { files, lessonBlocks, submissionFiles } from '@/db/schema'
import { getJobQueue } from '@/server/adapters/jobs'
import { getStorage } from '@/server/adapters/storage'
import type { CurrentUser } from '@/server/auth/current-user'
import { isEnrolled, openLesson } from '@/server/queries/enrollment'
import { taughtCourses } from '@/server/queries/taught-courses'

export type StoredFile = typeof files.$inferSelect

/** How many uploads someone may have waiting that are not part of anything yet. */
const MAX_WAITING = 50

/** A file nothing refers to: its form was never sent, or what it was in is gone. */
const unclaimed = () => {
  const db = getDb()
  return and(
    not(exists(db.select().from(lessonBlocks).where(eq(lessonBlocks.fileId, files.id)))),
    not(exists(db.select().from(submissionFiles).where(eq(submissionFiles.fileId, files.id)))),
  )
}

const teaches = async (user: CurrentUser, courseId: string) =>
  (await taughtCourses(user)).some((c) => c.id === courseId)

/** Whether someone may put a file in a course: the people in it, and whoever runs it. */
export const mayUpload = async (user: CurrentUser, courseId: string): Promise<boolean> =>
  (await isEnrolled(user.id, courseId)) || (await teaches(user, courseId))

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

/** Keeps an upload, or returns null when this person has too many waiting already. */
export async function storeFile(
  user: CurrentUser,
  upload: {
    courseId: string
    name: string
    contentType: string
    size: number
    body: ReadableStream<Uint8Array>
  },
): Promise<StoredFile | null> {
  const db = getDb()
  const waiting = await db.$count(files, and(eq(files.uploadedBy, user.id), unclaimed()))
  if (waiting >= MAX_WAITING) return null

  const { body, name, ...facts } = upload
  // Recorded first. A file with no record would never be found again, while a
  // record whose upload failed is removed here or by the next sweep.
  const file = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(files)
      .values({ orgId: user.orgId, uploadedBy: user.id, name: cleanName(name), ...facts })
      .returning()
    const { courseId } = upload
    await getJobQueue().enqueue(tx, { kind: 'sweepFiles', actor: user, input: { courseId } })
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
 * A file this person may read, or null. That is whoever uploaded it, the
 * people running its course, and for a file in a lesson, anyone who could
 * open that lesson at `now`.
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
  if (file.uploadedBy === user.id || (await teaches(user, file.courseId))) return file
  const [block] = await db.select().from(lessonBlocks).where(eq(lessonBlocks.fileId, fileId))
  return block && (await openLesson(user, block.lessonId, now)) ? file : null
}

/**
 * The files a form names, provided this person uploaded every one of them to
 * this course and none is part of anything yet. Null otherwise.
 */
export async function claimFiles(
  tx: Database,
  user: Pick<CurrentUser, 'id'>,
  courseId: string,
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
        eq(files.courseId, courseId),
        unclaimed(),
      ),
    )
    // Held so that `sweepFiles` cannot remove one before it is claimed.
    .for('update')
  return found.length === ids.length ? found : null
}

/**
 * Removes a course's files that have belonged to nothing for a day, which is
 * long enough to finish the form they were uploaded for.
 */
export async function sweepFiles(
  actor: Pick<CurrentUser, 'orgId'>,
  courseId: string,
): Promise<void> {
  const db = getDb()
  const old = sql`${files.createdAt} < now() - interval '1 day'`
  const stale = await db
    .select({ id: files.id })
    .from(files)
    .where(and(eq(files.orgId, actor.orgId), eq(files.courseId, courseId), old, unclaimed()))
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
