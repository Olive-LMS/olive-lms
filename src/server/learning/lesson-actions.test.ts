// @vitest-environment node
import { and, eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import { courses, lessonProgress, notes, users } from '@/db/schema'
import { getCourseDetail } from '@/server/queries/course-detail'
import { getDashboard } from '@/server/queries/dashboard'
import { getLesson } from '@/server/queries/lesson'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import * as learning from './lesson-actions'

vi.mock('@/db/client', () => import('@/test/db'))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`)
  },
  notFound: () => {
    throw new Error('not found')
  },
}))
vi.mock('@/server/clock', () => ({ requestNow: () => '2026-05-20T10:00:00.000Z' }))

const who = vi.hoisted(() => ({ id: 'usr_donna' }))
vi.mock('@/server/auth/current-user', () => ({
  requireUser: async () => (await getDb().select().from(users).where(eq(users.id, who.id)))[0],
}))

const NOW = '2026-05-20T10:00:00.000Z'
const LESSON = 'lsn_psy101_6_2'

const run = (action: typeof learning.addNote, fields: Record<string, string> = {}) => {
  const form = new FormData()
  for (const [name, value] of Object.entries({ lessonId: LESSON, ...fields })) form.set(name, value)
  return action({}, form)
}
const lesson = async (id = LESSON) =>
  (await getLesson(who.id, 'crs_psy101', 'unit_psy101_6', id, NOW))!

beforeAll(migrateDatabase)
beforeEach(async () => {
  who.id = 'usr_donna'
  await emptyDatabase()
  await loadDemo(getDb())
})

describe('who may act on a lesson', () => {
  const refusesEverything = async (lessonId: string) => {
    const before = [await getDb().$count(lessonProgress), await getDb().$count(notes)]
    const fields = { lessonId, seconds: '5', body: 'Hello', noteId: 'note_donna_1' }
    for (const [name, action] of Object.entries(learning)) {
      await expect(run(action, fields), name).rejects.toThrow('not found')
    }
    expect([await getDb().$count(lessonProgress), await getDb().$count(notes)]).toEqual(before)
  }

  it('is nobody outside the course', async () => {
    who.id = 'usr_anisha'
    await refusesEverything(LESSON)
  })

  it('is nobody while its unit is locked', () => refusesEverything('lsn_psy101_8_1'))

  it('is no student while its course is a draft', async () => {
    await getDb().update(courses).set({ publishedAt: null }).where(eq(courses.id, 'crs_psy101'))
    await refusesEverything(LESSON)
  })

  it('is nobody for a lesson that does not exist', () => refusesEverything('lsn_nowhere'))
})

describe('completing a lesson', () => {
  it('counts toward the course, and can be undone', async () => {
    const percent = async () => (await getCourseDetail(who.id, 'crs_psy101', NOW, 'UTC'))!.progress
    const before = await percent()
    await run(learning.completeLesson)
    expect((await lesson()).completed).toBe(true)
    expect(await percent()).toBeGreaterThan(before)
    await run(learning.reopenLesson)
    expect((await lesson()).completed).toBe(false)
    expect(await percent()).toBe(before)
  })

  it('keeps the place in the video, and works where there is none yet', async () => {
    await run(learning.completeLesson)
    expect((await lesson()).positionSeconds).toBe(1638)
    await run(learning.completeLesson, { lessonId: 'lsn_psy101_6_3' })
    expect((await lesson('lsn_psy101_6_3')).completed).toBe(true)
  })

  it('is one person’s own', async () => {
    who.id = 'usr_carl'
    await run(learning.completeLesson)
    const donna = and(eq(lessonProgress.userId, 'usr_donna'), eq(lessonProgress.lessonId, LESSON))
    const done = async () =>
      (await getDb().select().from(lessonProgress).where(donna))[0]!.completedAt !== null
    expect(await done()).toBe(false)

    who.id = 'usr_donna'
    await run(learning.completeLesson)
    who.id = 'usr_carl'
    await run(learning.reopenLesson)
    expect(await done()).toBe(true)
  })
})

describe('the place in the video', () => {
  it('is where the lesson and the dashboard pick up again', async () => {
    await run(learning.savePosition, { seconds: '2340' })
    expect((await lesson()).positionSeconds).toBe(2340)
    const { continueLesson } = await getDashboard(who.id, NOW, 'UTC')
    expect(continueLesson).toMatchObject({ progress: 50 })
  })

  it('does not undo a completed lesson', async () => {
    await run(learning.completeLesson)
    await run(learning.savePosition, { seconds: '10' })
    expect(await lesson()).toMatchObject({ completed: true, positionSeconds: 10 })
  })

  it('has to be a sensible number', async () => {
    for (const seconds of ['-1', '1.5', 'x', '1e9']) {
      expect((await run(learning.savePosition, { seconds })).error, seconds).toBeTruthy()
    }
    expect((await lesson()).positionSeconds).toBe(1638)
  })
})

describe('notes', () => {
  it('are written at a moment in the video, or about the whole lesson', async () => {
    await run(learning.addNote, { body: 'At a moment', atSeconds: '90' })
    await run(learning.addNote, { body: 'About it all', atSeconds: '' })
    const mine = (await lesson()).notes.map((n) => [n.timeLabel, n.body])
    expect(mine).toContainEqual(['01:30', 'At a moment'])
    // Untimed notes come last, not at the start of the video.
    expect(mine.at(-1)).toEqual([null, 'About it all'])
  })

  it('refuse to be empty', async () => {
    expect((await run(learning.addNote, { body: '  ' })).error).toBeTruthy()
  })

  it('can be changed and deleted by the person who wrote them', async () => {
    await run(learning.updateNote, { noteId: 'note_donna_1', body: 'Changed' })
    expect((await lesson()).notes[0]!.body).toBe('Changed')
    await run(learning.deleteNote, { noteId: 'note_donna_1' })
    expect((await lesson()).notes).toHaveLength(5)
  })

  it('cannot be changed or deleted by a classmate', async () => {
    who.id = 'usr_carl'
    const theirs = { noteId: 'note_donna_1', body: 'Changed' }
    expect((await run(learning.updateNote, theirs)).error).toMatch(/no longer here/)
    expect((await run(learning.deleteNote, theirs)).error).toMatch(/no longer here/)
    who.id = 'usr_donna'
    expect((await lesson()).notes[0]!.body).not.toBe('Changed')
  })
})
