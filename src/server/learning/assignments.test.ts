// @vitest-environment node
import { asc, eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadDemo } from '@/db/demo'
import {
  assignments,
  courses,
  enrollments,
  files,
  gradeItems,
  grades,
  jobs,
  lessonBlocks,
  organizations,
  submissionFiles,
  submissions,
  users,
} from '@/db/schema'
import type { CurrentUser } from '@/server/auth/current-user'
import { GET } from '@/app/api/files/[file]/route'
import { POST } from '@/app/api/files/route'
import {
  claimFiles,
  cleanName,
  readableFile,
  storeFile,
  sweepFiles,
  type FileOwner,
} from '@/server/files/files'
import { startJobs } from '@/server/jobs'
import { getAssignment, getAssignments } from '@/server/queries/assignment'
import { getGradebook } from '@/server/queries/gradebook'
import { getBlocks } from '@/server/queries/lesson'
import { getCollection } from '@/server/queries/teaching'
import { saveAssignment, stopCollecting } from '@/server/teaching/assignment-actions'
import { deleteItem, updateItem } from '@/server/teaching/grading-actions'
import { addBlock, deleteBlock, updateBlock } from '@/server/teaching/material-actions'
import { emptyDatabase, getDb, migrateDatabase } from '@/test/db'
import { handIn } from './assignment-actions'

vi.mock('@/db/client', () => import('@/test/db'))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('not found')
  },
}))
vi.mock('@/lib/env', () => ({
  getEnv: () => ({ APP_URL: 'https://olive.example', UPLOAD_MAX_MB: 1 }),
}))

const clock = vi.hoisted(() => ({ now: '' }))
vi.mock('@/server/clock', () => ({ requestNow: () => clock.now, currentNow: () => clock.now }))

const who = vi.hoisted(() => ({ id: null as string | null }))
vi.mock('@/server/auth/current-user', () => {
  const me = async () =>
    who.id === null ? null : (await getDb().select().from(users).where(eq(users.id, who.id)))[0]
  return {
    getCurrentUser: me,
    requireUser: me,
    requireRole: async (...roles: string[]) => {
      const user = await me()
      if (!roles.includes(user!.role)) throw new Error('not found')
      return user
    },
  }
})

const kept = vi.hoisted(() => new Map<string, Uint8Array>())
const broken = vi.hoisted(() => ({ is: false }))
/** The part of a file each read from storage asked for. */
const asked = vi.hoisted((): ({ start: number; end: number } | undefined)[] => [])
vi.mock('@/server/adapters/storage', () => ({
  getStorage: () => ({
    put: async (key: string, body: ReadableStream) => {
      if (broken.is) throw new Error('disk full')
      kept.set(key, new Uint8Array(await new Response(body).arrayBuffer()))
    },
    get: async (key: string, range?: { start: number; end: number }) => {
      asked.push(range)
      const bytes = range ? kept.get(key)?.slice(range.start, range.end + 1) : kept.get(key)
      return bytes ? new Blob([bytes as BlobPart]).stream() : null
    },
    delete: async (key: string) => void kept.delete(key),
  }),
}))

const PSY = 'crs_psy101'
const FINAL = 'gitm_psy101_final_1' // Text or files, twice, until two days after it is due.
const PROPOSAL = 'gitm_psy101_assignment_2'
const SOC = 'gitm_soc101_assignment_1' // Already due, and takes no late work.
const LESSON = 'lsn_psy101_6_2'
const LOCKED = 'lsn_psy101_8_1'

const doc = (text: string) =>
  JSON.stringify({
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  })

type Action = typeof handIn
const run = (action: Action, fields: Record<string, string | string[]>) => {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) {
    for (const one of [value].flat()) form.append(name, one)
  }
  return action({}, form)
}
const give = (fields: Record<string, string | string[]> = {}) =>
  run(handIn, { itemId: FINAL, attempt: '1', body: doc('My essay'), ...fields })

const ofCourse = (courseId: string) => ({ ownerKind: 'course', courseId }) as const
const ofPerson = (personId: string) => ({ ownerKind: 'person', personId }) as const
const ofInstitution = { ownerKind: 'institution' } as const
const person = async (id: string) =>
  (await getDb().select().from(users).where(eq(users.id, id)))[0] as CurrentUser
const upload = async (
  as: string,
  owner: string | FileOwner = PSY,
  name = 'essay.pdf',
  contentType = 'application/pdf',
  text = 'hello',
) => {
  const { size } = new Blob([text])
  const facts = { name, contentType, size, body: new Blob([text]).stream() }
  const whose = typeof owner === 'string' ? ofCourse(owner) : owner
  return (await storeFile(await person(as), { owner: whose, ...facts }, clock.now))!
}
const fetchFile = (id: string, headers = {}) =>
  GET(new Request(`https://olive.example/api/files/${id}`, { headers }), {
    params: Promise.resolve({ file: id }),
  })
const handedIn = (itemId = FINAL) =>
  getDb()
    .select()
    .from(submissions)
    .where(eq(submissions.gradeItemId, itemId))
    .orderBy(asc(submissions.attempt))

beforeAll(migrateDatabase)
beforeEach(async () => {
  who.id = 'usr_donna'
  clock.now = '2026-05-20T10:00:00.000Z'
  kept.clear()
  asked.length = 0
  broken.is = false
  await emptyDatabase()
  await loadDemo(getDb())
})

describe('handing in', () => {
  it('keeps the text and files together, with a receipt', async () => {
    const file = await upload('usr_donna')
    expect((await give({ fileId: file.id })).done).toMatch(
      /^Handed in Wed, May 20, 10:00\sAM UTC\.$/,
    )
    const view = (await getAssignment('usr_donna', PSY, FINAL, clock.now))!
    expect(view.status).toBe('handed-in')
    expect(view.window.attemptsLeft).toBe(1)
    expect(view.attempts).toHaveLength(1)
    expect(view.attempts[0]).toMatchObject({
      attempt: 1,
      isLate: false,
      submittedAt: clock.now,
      body: JSON.parse(doc('My essay')),
      files: [{ id: file.id, name: 'essay.pdf', size: 5 }],
    })
  })

  it('needs something to hand in, of a kind that was asked for', async () => {
    expect((await give({ body: '' })).error).toBe('Add your work first.')
    // This one takes no links, so a link is not work.
    expect((await give({ body: '', link: 'https://example.com' })).error).toBeTruthy()
    const linked = { itemId: PROPOSAL, attempt: '3', body: '' }
    expect((await give({ ...linked, link: 'javascript:alert(1)' })).error).toMatch(/https/)
    expect((await give({ ...linked, link: 'https://example.com/a' })).done).toBeTruthy()
    expect(await handedIn()).toHaveLength(0)
  })

  /** A document whose JSON, as the editor sends it, is exactly this long. */
  const docOfLength = (length: number) => doc('a'.repeat(length - doc('').length))
  const linked = (href: string) =>
    JSON.stringify({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'me', marks: [{ type: 'link', attrs: { href } }] }],
        },
      ],
    })

  it.each([
    ['one character too long', docOfLength(200_001), /answer is too long/],
    ['cut off part way', doc('My essay').slice(0, -3), /answer could not be read/],
    ['not a document', '<p>My essay</p>', /answer could not be read/],
    ['linked to a telephone', linked('tel:+15550100'), /link in your answer/],
  ])('refuses text that is %s, with or without something beside it', async (_what, body, why) => {
    const file = await upload('usr_donna')
    const beside: Record<string, string>[] = [{}, { fileId: file.id }]
    for (const more of beside) {
      expect((await give({ body, ...more })).error).toMatch(why)
    }
    const proposal = { itemId: PROPOSAL, attempt: '3', link: 'https://example.com/a' }
    expect((await give({ ...proposal, body })).error).toMatch(why)
    expect(await handedIn()).toHaveLength(0)
    expect(await handedIn(PROPOSAL)).toHaveLength(2)
    expect(await getDb().$count(submissionFiles, eq(submissionFiles.fileId, file.id))).toBe(0)
  })

  it('takes text of exactly the longest length', async () => {
    expect((await give({ body: docOfLength(200_000) })).done).toBeTruthy()
  })

  it.each([
    ['never written in', ''],
    ['emptied', JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }] })],
    ['only space', doc(' \n\t\u00a0 ')],
  ])('takes a file beside text that was %s', async (_what, body) => {
    const file = await upload('usr_donna')
    expect((await give({ body, fileId: file.id })).done).toBeTruthy()
    expect((await handedIn())[0]!.body).toBeNull()
  })

  it('counts a second press of the button once', async () => {
    await give()
    expect((await give()).error).toMatch(/already handed this in/)
    expect(await handedIn()).toHaveLength(1)
  })

  it('adds another attempt beside the first, until they run out', async () => {
    await give()
    await give({ attempt: '2', body: doc('Better') })
    expect((await give({ attempt: '3' })).error).toBe('You have used every attempt.')
    expect((await handedIn()).map((s) => JSON.stringify(s.body))).toEqual([
      expect.stringContaining('My essay'),
      expect.stringContaining('Better'),
    ])
  })

  it('takes late work until the last day for it, and says it is late', async () => {
    clock.now = '2026-06-16T09:00:00.000Z'
    expect((await give()).done).toBeTruthy()
    const view = (await getAssignment('usr_donna', PSY, FINAL, clock.now))!
    expect(view.attempts[0]!.isLate).toBe(true)
    clock.now = '2026-06-18T00:00:00.000Z'
    expect((await give({ attempt: '2' })).error).toMatch(/closed/)
    expect(await handedIn()).toHaveLength(1)
  })

  it('is over at the due date when late work is not taken', async () => {
    const late = { itemId: SOC, link: 'https://example.com' }
    expect((await give(late)).error).toMatch(/closed/)
    clock.now = '2026-04-24T12:00:00.000Z'
    expect((await give(late)).done).toBeTruthy()
  })

  it('is only for students who can open the course', async () => {
    who.id = 'usr_anisha' // Not in this course.
    await expect(give()).rejects.toThrow('not found')
    who.id = 'usr_maya' // Teaches it.
    expect((await give()).error).toBe('Only students hand work in.')
    who.id = 'usr_donna'
    await getDb().update(courses).set({ publishedAt: null }).where(eq(courses.id, PSY))
    await expect(give()).rejects.toThrow('not found')
    expect(await handedIn()).toHaveLength(0)
  })

  it('does not take an item nobody hands in', async () => {
    await expect(give({ itemId: 'gitm_psy101_quiz_1' })).rejects.toThrow('not found')
  })

  it('takes only files this student uploaded here and has not used', async () => {
    const mine = await upload('usr_donna')
    const carls = await upload('usr_carl')
    const elsewhere = await upload('usr_donna', 'crs_soc101')
    for (const other of [carls.id, elsewhere.id, 'file_none']) {
      expect((await give({ fileId: [mine.id, other] })).error, other).toMatch(/no longer here/)
    }
    expect(await handedIn()).toHaveLength(0)
    await give({ fileId: mine.id })
    expect((await give({ attempt: '2', fileId: mine.id })).error).toMatch(/no longer here/)
  })
})

describe('where a student sees it', () => {
  it('lists each one with where it stands, for that student', async () => {
    const list = async (userId: string) =>
      (await getAssignments(userId, PSY, clock.now)).map((a) => [a.itemId, a.status])
    expect(await list('usr_donna')).toEqual([
      [PROPOSAL, 'marked'],
      [FINAL, 'to-do'],
    ])
    expect(await list('usr_carl')).toEqual([
      [PROPOSAL, 'missing'],
      [FINAL, 'to-do'],
    ])
  })

  it('never shows another student’s work or mark', async () => {
    const view = (await getAssignment('usr_carl', PSY, PROPOSAL, clock.now))!
    expect(view.attempts).toEqual([])
    expect(view.mark).toBeNull()
  })

  it('is nowhere outside the course, or under another one', async () => {
    expect(await getAssignment('usr_anisha', PSY, FINAL, clock.now)).toBeNull()
    expect(await getAssignment('usr_donna', 'crs_soc101', FINAL, clock.now)).toBeNull()
  })

  it('is linked from the gradebook, where there is something to hand in', async () => {
    const view = (await getGradebook('usr_donna', PSY, clock.now, 'UTC'))!
    expect(Object.keys(view.handInHrefs).sort()).toEqual([PROPOSAL, FINAL].sort())
  })
})

describe('in the institution’s zone', () => {
  const ZONE = 'Asia/Dubai'
  const settings = { courseId: PSY, itemId: FINAL, acceptsText: 'on' }
  const as = async <T>(id: string, act: () => Promise<T>) => {
    const before = who.id
    who.id = id
    const done = await act()
    who.id = before
    return done
  }
  beforeEach(async () => {
    await getDb().update(organizations).set({ timeZone: ZONE })
  })

  it('closes at 23:59 there on the day it is due', async () => {
    const [item] = await getDb().select().from(gradeItems).where(eq(gradeItems.id, FINAL))
    await as('usr_maya', async () => {
      const at = { courseId: PSY, itemId: FINAL, categoryId: item!.categoryId }
      const fields = { ...at, name: 'Final', points: '100', due: '2027-03-05' }
      expect((await run(updateItem, fields)).done).toBeTruthy()
      expect((await run(saveAssignment, { ...settings, late: 'refuse' })).done).toBeTruthy()
    })
    const view = async () => (await getAssignment('usr_donna', PSY, FINAL, clock.now))!
    expect((await view()).dueAt).toBe('2027-03-05T19:59:00.000Z')

    clock.now = '2027-03-05T20:00:00.000Z'
    expect((await give()).error).toMatch(/closed/)
    expect((await view()).window.closed).toBe('time')
    clock.now = '2027-03-05T19:59:59.000Z'
    expect((await give()).done).toBeTruthy()
    expect((await view()).attempts[0]).toMatchObject({
      isLate: false,
      submittedAt: clock.now,
    })
  })

  it('takes late work to the end of a day there, and keeps the time of one saved again', async () => {
    const lateUntil = async () =>
      (await getDb().select().from(assignments).where(eq(assignments.gradeItemId, FINAL)))[0]!
        .lateUntil
    const save = (day: string) =>
      as('usr_maya', () => run(saveAssignment, { ...settings, late: 'until', lateUntil: day }))
    await save('2026-06-30')
    expect(await lateUntil()).toBe('2026-06-30T19:59:00.000Z')

    const noon = '2026-06-30T08:00:00.000Z'
    await getDb()
      .update(assignments)
      .set({ lateUntil: noon })
      .where(eq(assignments.gradeItemId, FINAL))
    await save('2026-06-30')
    expect(await lateUntil()).toBe(noon)
  })
})

describe('setting it up', () => {
  const EXAM = 'gitm_psy101_quiz_1'
  const settings = { courseId: PSY, itemId: EXAM, acceptsText: 'on', late: 'accept' }
  const stored = async (id = EXAM) =>
    (await getDb().select().from(assignments).where(eq(assignments.gradeItemId, id)))[0]
  beforeEach(() => {
    who.id = 'usr_maya'
  })

  it('starts, changes and stops', async () => {
    await run(saveAssignment, { ...settings, attempts: '3', instructions: doc('Do this') })
    expect(await stored()).toMatchObject({ acceptsText: true, acceptsFiles: false, maxAttempts: 3 })
    await run(saveAssignment, { ...settings, late: 'until', lateUntil: '2026-04-30' })
    expect(await stored()).toMatchObject({
      latePolicy: 'until',
      lateUntil: '2026-04-30T23:59:00.000Z',
      maxAttempts: null,
      instructions: null,
    })
    await run(stopCollecting, { courseId: PSY, itemId: EXAM })
    expect(await stored()).toBeUndefined()
  })

  it('refuses settings that make no sense', async () => {
    const { acceptsText: _none, ...nothing } = settings
    const wrong: Record<string, string>[] = [
      nothing,
      { ...settings, late: 'perhaps' },
      { ...settings, late: 'until' },
      { ...settings, late: 'until', lateUntil: '2026-04-27' }, // The day it is due.
      { ...settings, attempts: '0' },
      { ...settings, itemId: 'gitm_mat201_homework_1' }, // Not Maya’s.
    ]
    for (const fields of wrong) {
      expect((await run(saveAssignment, fields)).error, JSON.stringify(fields)).toBeTruthy()
    }
    expect(await stored()).toBeUndefined()
    expect(await stored('gitm_mat201_homework_1')).toBeUndefined()
  })

  it('keeps the instructions there were when new ones cannot be read', async () => {
    await run(saveAssignment, { ...settings, instructions: doc('Do this') })
    const before = await stored()
    const long = doc('a'.repeat(200_000))
    expect((await run(saveAssignment, { ...settings, instructions: long })).error).toMatch(
      /too long/,
    )
    expect(await stored()).toEqual(before)
  })

  it('says why lesson text cannot be read', async () => {
    const block = { courseId: PSY, lessonId: LESSON, kind: 'text' }
    const before = await getDb().$count(lessonBlocks)
    const long = doc('a'.repeat(200_000))
    expect((await run(addBlock, { ...block, doc: long })).error).toMatch(/too long/)
    expect((await run(addBlock, { ...block, doc: '' })).error).toBe('Write something first.')
    expect(await getDb().$count(lessonBlocks)).toBe(before)
  })

  it('cannot be undone once there is work, which would be lost with it', async () => {
    await getDb().delete(grades).where(eq(grades.gradeItemId, PROPOSAL))
    const target = { courseId: PSY, itemId: PROPOSAL }
    expect((await run(stopCollecting, target)).error).toMatch(/handed work in/)
    expect((await run(deleteItem, target)).error).toMatch(/handed work in/)
    expect(await handedIn(PROPOSAL)).toHaveLength(2)
  })

  it('shows the latest attempt, whether it was late, and whether it is marked yet', async () => {
    const latest = async () => {
      const [item] = await getDb().select().from(gradeItems).where(eq(gradeItems.id, PROPOSAL))
      return (await getCollection(item!)).latest
    }
    expect(await latest()).toEqual({
      usr_donna: {
        attempt: 2,
        submittedAt: '2026-05-05T08:05:00.000Z',
        isLate: true,
        isNew: false,
      },
    })
    who.id = 'usr_donna'
    await give({ itemId: PROPOSAL, attempt: '3' })
    expect((await latest()).usr_donna).toMatchObject({ attempt: 3, isNew: true })
  })
})

describe('uploading', () => {
  const post = (init: RequestInit & { course?: string } = {}) => {
    const { course = PSY, ...rest } = init
    return POST(
      new Request(`https://olive.example/api/files?course=${course}`, {
        method: 'POST',
        body: 'hello',
        ...rest,
        headers: { 'x-file-name': 'r%C3%A9sum%C3%A9.txt', 'content-length': '5', ...rest.headers },
      }),
    )
  }

  it('keeps the file and answers with what the form needs', async () => {
    const response = await post()
    expect(response.status).toBe(200)
    const file = await response.json()
    expect(file).toEqual({ id: expect.stringMatching(/^file_/), name: 'résumé.txt', size: 5 })
    expect(new TextDecoder().decode(kept.get(file.id))).toBe('hello')
  })

  it('is for people in the course', async () => {
    who.id = null
    expect((await post()).status).toBe(401)
    who.id = 'usr_anisha'
    expect((await post()).status).toBe(404)
    who.id = 'usr_tomas' // An administrator, enrolled in nothing.
    expect((await post()).status).toBe(200)
    expect(await getDb().$count(files)).toBe(1)
  })

  it('refuses what has no name, no size, or too much of one', async () => {
    expect((await post({ headers: { 'x-file-name': '' } })).status).toBe(400)
    expect((await post({ headers: { 'x-file-name': '%' } })).status).toBe(400)
    expect((await post({ headers: { 'content-length': '0' } })).status).toBe(400)
    expect((await post({ headers: { 'content-length': '1000001' } })).status).toBe(413)
    expect(await getDb().$count(files)).toBe(0)
  })

  it('leaves no record of a file that could not be kept', async () => {
    broken.is = true
    await expect(post()).rejects.toThrow('disk full')
    expect(await getDb().$count(files)).toBe(0)
  })

  it('stops someone who only ever uploads', async () => {
    for (let i = 0; i < 50; i++) await upload('usr_donna')
    expect((await post()).status).toBe(429)
    who.id = 'usr_carl'
    expect((await post()).status).toBe(200)
  })

  it('takes the name and leaves the path', () => {
    expect(cleanName('C:\\Users\\me\\essay.pdf')).toBe('essay.pdf')
    expect(cleanName('../../etc/passwd')).toBe('passwd')
    expect(cleanName('a"b\r\n.txt')).toBe('ab.txt')
    expect(cleanName('  ')).toBe('file')
    expect(cleanName(`${'x'.repeat(300)}.pdf`)).toMatch(/^x{196}\.pdf$/)
  })
})

describe('who can read a file', () => {
  const readers = async (id: string) => {
    const able: string[] = []
    for (const person of ['usr_donna', 'usr_carl', 'usr_anisha', 'usr_maya', 'usr_tomas', null]) {
      who.id = person
      if ((await fetchFile(id)).status === 200) able.push(String(person))
    }
    return able
  }

  it('is the student and the people teaching, for work handed in', async () => {
    const file = await upload('usr_donna')
    await give({ fileId: file.id })
    expect(await readers(file.id)).toEqual(['usr_donna', 'usr_maya', 'usr_tomas'])
  })

  it('is everyone who can open the lesson, for a file in one', async () => {
    const add = async (lessonId: string) => {
      who.id = 'usr_maya'
      const file = await upload('usr_maya')
      const fields = { courseId: PSY, lessonId, kind: 'file', title: 'Reading', fileId: file.id }
      expect((await run(addBlock, fields)).done).toBeTruthy()
      return file.id
    }
    expect(await readers(await add(LESSON))).toEqual(
      expect.arrayContaining(['usr_donna', 'usr_maya', 'usr_tomas']),
    )
    expect(await readers(await add(LESSON))).not.toContain('usr_anisha')
    expect(await readers(await add(LOCKED))).toEqual(['usr_maya', 'usr_tomas'])
  })

  it('is that person alone, for a file of their own', async () => {
    expect(await readers((await upload('usr_donna', ofPerson('usr_donna'))).id)).toEqual([
      'usr_donna',
    ])
    // Whose it is and who uploaded it are two questions.
    const given = await upload('usr_tomas', ofPerson('usr_carl'))
    expect(await readers(given.id)).toEqual(['usr_carl', 'usr_tomas'])
  })

  it('is everyone signed in there, for the institution’s', async () => {
    const logo = await upload('usr_tomas', ofInstitution, 'logo.png', 'image/png')
    const everyone = ['usr_donna', 'usr_carl', 'usr_anisha', 'usr_maya', 'usr_tomas']
    expect(await readers(logo.id)).toEqual(everyone)
  })

  it('is nobody from another institution, whatever it belongs to', async () => {
    const [other] = await getDb()
      .insert(organizations)
      .values({ name: 'Elsewhere', slug: 'elsewhere' })
      .returning()
    const stranger = { ...(await person('usr_tomas')), id: 'usr_stranger', orgId: other!.id }
    for (const owner of [ofCourse(PSY), ofPerson('usr_donna'), ofInstitution]) {
      const { id } = await upload('usr_donna', owner)
      expect(await readableFile(stranger, id, clock.now), owner.ownerKind).toBeNull()
    }
  })

  it('never lets one run as a page of this site', async () => {
    const page = await upload('usr_donna', PSY, 'x.html', 'text/html')
    const picture = await upload('usr_donna', PSY, 'é’s.png', 'image/png')
    const drawing = await upload('usr_donna', PSY, 'x.svg', 'image/svg+xml')
    for (const { id } of [page, drawing]) {
      const { headers } = await fetchFile(id)
      expect(headers.get('content-type')).toBe('application/octet-stream')
      expect(headers.get('content-disposition')).toMatch(/^attachment/)
      expect(headers.get('x-content-type-options')).toBe('nosniff')
      expect(headers.get('content-security-policy')).toContain('sandbox')
    }
    const { headers } = await fetchFile(picture.id)
    expect(headers.get('content-type')).toBe('image/png')
    expect(headers.get('content-disposition')).toBe("inline; filename*=UTF-8''%C3%A9%E2%80%99s.png")
  })

  it('checks again before saying a kept copy is still good', async () => {
    const file = await upload('usr_donna')
    const fresh = { 'if-none-match': `"${file.id}"` }
    expect((await fetchFile(file.id, fresh)).status).toBe(304)
    who.id = 'usr_carl'
    expect((await fetchFile(file.id, fresh)).status).toBe(404)
  })
})

describe('part of a file', () => {
  const TEXT = 'Seven newts and a toad.' // 23 bytes
  const video = () => upload('usr_donna', PSY, 'pond.mp4', 'video/mp4', TEXT)

  it.each([
    ['bytes=0-0', 'S', 'bytes 0-0/23'],
    ['bytes=6-10', 'newts', 'bytes 6-10/23'],
    ['bytes=18-', 'toad.', 'bytes 18-22/23'],
    ['bytes=-5', 'toad.', 'bytes 18-22/23'],
    ['bytes=22-22', '.', 'bytes 22-22/23'],
    ['bytes=18-9000', 'toad.', 'bytes 18-22/23'],
    ['bytes=-9000', TEXT, 'bytes 0-22/23'],
    ['Bytes=6-10', 'newts', 'bytes 6-10/23'],
  ])('answers %s with that part alone', async (range, part, contentRange) => {
    const { id } = await video()
    const response = await fetchFile(id, { range })
    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe(contentRange)
    expect(response.headers.get('content-length')).toBe(String(part.length))
    expect(response.headers.get('accept-ranges')).toBe('bytes')
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('content-security-policy')).toContain('sandbox')
    expect(await response.text()).toBe(part)
    // Storage is asked for the part, not for everything to be cut down here.
    expect(asked).toHaveLength(1)
    expect(asked[0]).toBeDefined()
  })

  it.each(['bytes=23-', 'bytes=23-40', 'bytes=-0', `bytes=${'9'.repeat(400)}-`])(
    'says %s is past the end',
    async (range) => {
      const { id } = await video()
      const response = await fetchFile(id, { range })
      expect(response.status).toBe(416)
      expect(response.headers.get('content-range')).toBe('bytes */23')
      expect(await response.text()).toBe('')
      expect(asked).toEqual([])
    },
  )

  it.each([
    'bytes=0-1,6-10',
    'bytes=10-6',
    'bytes=-',
    'bytes=1.5-4',
    'bytes=a-4',
    'items=0-4',
    '0-4',
  ])('sends the whole file for %s', async (range) => {
    const { id } = await video()
    const response = await fetchFile(id, { range })
    expect(response.status).toBe(200)
    expect(response.headers.get('content-range')).toBeNull()
    expect(response.headers.get('content-length')).toBe('23')
    expect(response.headers.get('accept-ranges')).toBe('bytes')
    expect(await response.text()).toBe(TEXT)
  })

  it('is cut only from the copy the reader says it has', async () => {
    const { id } = await video()
    const range = 'bytes=6-10'
    expect((await fetchFile(id, { range, 'if-range': `"${id}"` })).status).toBe(206)
    for (const other of ['"file_other"', `W/"${id}"`, 'Wed, 20 May 2026 10:00:00 GMT']) {
      const response = await fetchFile(id, { range, 'if-range': other })
      expect(response.status, other).toBe(200)
      expect(await response.text()).toBe(TEXT)
    }
  })

  it('applies to reading the file, and not to asking about it', async () => {
    const { id } = await video()
    const response = await GET(
      new Request(`https://olive.example/api/files/${id}`, {
        method: 'HEAD',
        headers: { range: 'bytes=6-10' },
      }),
      { params: Promise.resolve({ file: id }) },
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('content-length')).toBe('23')
  })

  it('is refused like the whole to anyone who may not read it', async () => {
    const { id } = await video()
    expect((await fetchFile(id, { range: 'bytes=6-10' })).status).toBe(206)
    asked.length = 0
    for (const person of ['usr_carl', 'usr_anisha', null]) {
      who.id = person
      // A range past the end too, so a stranger does not learn how long it is.
      for (const range of ['bytes=6-10', 'bytes=-5', 'bytes=23-']) {
        const response = await fetchFile(id, { range })
        expect(response.status, `${person} ${range}`).toBe(404)
        expect(response.headers.get('content-range')).toBeNull()
      }
    }
    expect(asked).toEqual([])
  })
})

describe('a file in a lesson', () => {
  const target = { courseId: PSY, lessonId: LESSON }
  beforeEach(() => {
    who.id = 'usr_maya'
  })
  const last = async () => (await getBlocks(LESSON)).at(-1)!

  it('is a picture only when a browser can show it, and has a description', async () => {
    const pdf = await upload('usr_maya')
    const png = await upload('usr_maya', PSY, 'a.png', 'image/png')
    const add = (fields: Record<string, string>) =>
      run(addBlock, { ...target, kind: 'image', alt: 'A frog', ...fields })
    expect((await add({ fileId: pdf.id })).error).toMatch(/picture/)
    expect((await add({ fileId: png.id, alt: '' })).error).toMatch(/Describe/)
    expect((await add({ fileId: '' })).error).toBeTruthy()
    expect((await add({ fileId: png.id })).done).toBeTruthy()
    expect(await last()).toMatchObject({ kind: 'image', file: { name: 'a.png' } })
  })

  it('cannot be a file a student handed in', async () => {
    const work = await upload('usr_donna')
    const state = await run(addBlock, { ...target, kind: 'file', title: 'X', fileId: work.id })
    expect(state.error).toMatch(/no longer here/)
  })

  it('can be renamed, or replaced', async () => {
    const [first, second] = [await upload('usr_maya'), await upload('usr_maya')]
    await run(addBlock, { ...target, kind: 'file', title: 'One', fileId: first.id })
    const { id: blockId } = await last()
    const edit = { ...target, blockId, kind: 'file', title: 'Two' }
    expect((await run(updateBlock, { ...edit, version: '1', fileId: first.id })).done).toBeTruthy()
    expect((await run(updateBlock, { ...edit, version: '2', fileId: second.id })).done).toBeTruthy()
    expect(await last()).toMatchObject({ data: { title: 'Two' }, file: { id: second.id } })
  })
})

describe('claiming a file', () => {
  it('is for whoever uploaded it, and for the owner it was uploaded to', async () => {
    const donna = await person('usr_donna')
    const owners = [
      ofCourse(PSY),
      ofCourse('crs_soc101'),
      ofPerson('usr_donna'),
      ofPerson('usr_carl'),
      ofInstitution,
    ]
    const uploads: string[] = []
    for (const owner of owners) uploads.push((await upload('usr_donna', owner)).id)
    const carls = await upload('usr_carl', ofPerson('usr_donna'))
    for (const [i, owner] of owners.entries()) {
      const taken: string[] = []
      for (const id of [...uploads, carls.id]) {
        if (await claimFiles(getDb(), donna, owner, [id])) taken.push(id)
      }
      expect(taken, JSON.stringify(owner)).toEqual([uploads[i]])
    }
  })

  it('leaves work and lessons with files of their course', async () => {
    for (const owner of [ofPerson('usr_donna'), ofInstitution]) {
      const { id } = await upload('usr_donna', owner)
      expect((await give({ fileId: id })).error, owner.ownerKind).toMatch(/no longer here/)
    }
    who.id = 'usr_maya'
    const { id } = await upload('usr_maya', ofPerson('usr_maya'))
    const block = { courseId: PSY, lessonId: LESSON, kind: 'file', title: 'X', fileId: id }
    expect((await run(addBlock, block)).error).toMatch(/no longer here/)
  })
})

describe('sweeping up', () => {
  const keptFor = (ms: number) => new Date(Date.parse(clock.now) - ms).toISOString()
  const DAY_MS = 86_400_000
  const age = (id: string, by = DAY_MS + 1000) =>
    getDb()
      .update(files)
      .set({ createdAt: keptFor(by) })
      .where(eq(files.id, id))
  const sweep = async (owner: Parameters<typeof sweepFiles>[1]) =>
    sweepFiles(await person('usr_tomas'), owner, clock.now)

  it('covers everybody in the institution, and then the institution itself', async () => {
    const [hers, his, recent, logo, newLogo, course] = [
      await upload('usr_donna', ofPerson('usr_donna')),
      await upload('usr_carl', ofPerson('usr_carl')),
      await upload('usr_donna', ofPerson('usr_donna')),
      await upload('usr_tomas', ofInstitution),
      await upload('usr_tomas', ofInstitution),
      await upload('usr_donna'),
    ]
    for (const { id } of [hers, his, logo, course]) await age(id)
    for (const { id } of [recent, newLogo]) await age(id, DAY_MS - 1000)
    const left = async () => {
      const rows = await getDb().select({ id: files.id }).from(files)
      // A record and its bytes go together.
      expect(rows.map((row) => row.id).sort()).toEqual([...kept.keys()].sort())
      return [...kept.keys()].sort()
    }

    await sweep({ ownerKind: 'person' })
    expect(await left()).toEqual([recent, logo, newLogo, course].map((f) => f.id).sort())
    await sweep(ofInstitution)
    expect(await left()).toEqual([recent, newLogo, course].map((f) => f.id).sort())
    await sweep(ofCourse(PSY))
    expect(await left()).toEqual([recent, newLogo].map((f) => f.id).sort())
  })

  it('leaves another institution’s people and files alone', async () => {
    const { id } = await upload('usr_donna', ofPerson('usr_donna'))
    await age(id)
    const [other] = await getDb()
      .insert(organizations)
      .values({ name: 'Elsewhere', slug: 'elsewhere' })
      .returning()
    await sweepFiles({ orgId: other!.id }, { ownerKind: 'person' }, clock.now)
    expect([...kept.keys()]).toEqual([id])
  })

  it('removes old files nothing uses, and no others', async () => {
    const [abandoned, recent, given, shown, elsewhere] = [
      await upload('usr_donna'),
      await upload('usr_donna'),
      await upload('usr_donna'),
      await upload('usr_maya'),
      await upload('usr_donna', 'crs_soc101'),
    ]
    await give({ fileId: given.id })
    who.id = 'usr_maya'
    const block = { courseId: PSY, lessonId: LESSON }
    await run(addBlock, { ...block, kind: 'file', title: 'X', fileId: shown.id })
    for (const { id } of [abandoned, given, shown, elsewhere]) await age(id)

    await sweep(ofCourse(PSY))
    expect([...kept.keys()].sort()).toEqual([recent.id, given.id, shown.id, elsewhere.id].sort())
    expect(await getDb().$count(files)).toBe(4)

    const [row] = await getDb().select().from(lessonBlocks).where(eq(lessonBlocks.fileId, shown.id))
    await run(deleteBlock, { ...block, blockId: row!.id })
    await sweep(ofCourse(PSY))
    expect(kept.has(shown.id)).toBe(false)
  })

  it('is a job each upload leaves behind, for its own course', async () => {
    const [here, there] = [await upload('usr_maya'), await upload('usr_donna', 'crs_soc101')]
    for (const { id } of [here, there]) await age(id)
    await getDb().delete(jobs).where(eq(jobs.actorId, 'usr_maya'))
    await startJobs().stop(20_000)
    expect([...kept.keys()]).toEqual([here.id])
    expect(await getDb().$count(jobs)).toBe(0)
  })

  it('is still done for a waiting job that names only a course', async () => {
    const [here, hers] = [
      await upload('usr_donna'),
      await upload('usr_donna', ofPerson('usr_donna')),
    ]
    for (const { id } of [here, hers]) await age(id)
    await getDb().delete(jobs)
    const { orgId } = await person('usr_maya')
    const job = { orgId, actorId: 'usr_maya', kind: 'sweepFiles', input: { courseId: PSY } }
    await getDb().insert(jobs).values(job)
    await startJobs().stop(20_000)
    expect([...kept.keys()]).toEqual([hers.id])
    expect(await getDb().$count(jobs)).toBe(0)
  })
})

it('a course goes with everything in it, files included', async () => {
  const file = await upload('usr_donna')
  await give({ fileId: file.id })
  await getDb().delete(enrollments).where(eq(enrollments.courseId, PSY))
  await getDb().delete(courses).where(eq(courses.id, PSY))
  expect(await getDb().$count(submissionFiles)).toBe(0)
  expect(await getDb().$count(files)).toBe(0)
})
