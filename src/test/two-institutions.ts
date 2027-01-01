import { createHash } from 'node:crypto'
import { getTableColumns } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'
import type { Database } from '@/db/client'
import * as t from '@/db/schema'
import { STANDARD_GRADING_SCHEME } from '@/server/grading/standard-scheme'

/**
 * Two institutions for one database. Larch College is the one whose people
 * act; Birch and Willow Institute is the one they must never reach.
 *
 * They are different shapes on purpose. Birch and Willow has more of nearly
 * everything, and its rows sort on both sides of Larch's, so a query that
 * forgot whose rows it wants meets some of theirs whichever end it starts from.
 * The first row Birch and Willow has in each table belongs with the first in
 * every other: that lesson is in that unit, of that course.
 */

/** The instant everything below is written around: a Wednesday morning. */
export const NOW = '2026-05-20T10:00:00.000Z'

type Rows = readonly [PgTable, readonly Record<string, unknown>[]]
export type Institution = {
  id: string
  name: string
  timeZone: string
  locale: string
  rows: readonly Rows[]
}

/** Checks each row against its table, except for the owner, which `load` fills in. */
const rows = <T extends PgTable>(
  table: T,
  list: readonly Omit<T['$inferInsert'], 'orgId'>[],
): Rows => [table, list]

const said = (text: string) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})

/** How the sign-in throttle files an address. */
const attemptsFor = (email: string) => createHash('sha256').update(email).digest('hex')

const LARCH_ID = '5a5a5a5a-0000-4000-8000-000000000001'
export const larch: Institution = {
  id: LARCH_ID,
  name: 'Larch College',
  timeZone: 'Asia/Dubai',
  locale: 'en-GB',
  rows: [
    rows(t.users, [
      person('usr_larch_admin', 'Ada Larch', 'admin'),
      person('usr_larch_educator', 'Edith Larch', 'educator'),
      person('usr_larch_student', 'Sam Larch', 'learner'),
      person('usr_larch_classmate', 'Pat Larch', 'learner'),
      person('usr_larch_newcomer', 'Noor Larch', 'learner'),
      { ...person('usr_larch_leaver', 'Lee Larch', 'learner'), status: 'deactivated' },
    ]),
    rows(t.verifications, [verification('ver_larch')]),
    rows(t.signInAttempts, [
      { key: attemptsFor('usr_larch_student@example.test'), attempts: 2, windowStartedAt: NOW },
    ]),
    rows(t.terms, [
      { id: 'trm_larch', name: 'Larch term', startsOn: '2026-04-06', endsOn: '2026-07-03' },
    ]),
    rows(t.courses, [
      {
        id: 'crs_larch',
        termId: 'trm_larch',
        code: 'LAR101',
        name: 'Larch botany',
        catalogOrder: 2,
        publishedAt: '2026-04-06T09:00:00.000Z',
      },
      {
        id: 'crs_larch_draft',
        termId: 'trm_larch',
        code: 'LAR202',
        name: 'Larch forestry',
        catalogOrder: 3,
      },
    ]),
    rows(t.enrollments, [
      enrolled('enr_larch_1', 'usr_larch_student', 'crs_larch', 'student'),
      enrolled('enr_larch_2', 'usr_larch_classmate', 'crs_larch', 'student'),
      enrolled('enr_larch_3', 'usr_larch_educator', 'crs_larch', 'instructor'),
    ]),
    rows(t.units, [
      unit('unit_larch', 'crs_larch', 1),
      { ...unit('unit_larch_late', 'crs_larch', 2), ...after('unit_larch') },
      unit('unit_larch_spare', 'crs_larch', 3),
    ]),
    rows(t.lessons, [
      lesson('lsn_larch', 'unit_larch', 1, 'video'),
      lesson('lsn_larch_next', 'unit_larch', 2, 'reading'),
      lesson('lsn_larch_spare', 'unit_larch_spare', 1, 'reading'),
    ]),
    rows(t.files, [
      file('file_larch', 'crs_larch', 'usr_larch_educator'),
      file('file_larch_essay', 'crs_larch', 'usr_larch_student'),
      file('file_larch_of_student', 'crs_larch', 'usr_larch_student'),
      file('file_larch_of_educator', 'crs_larch', 'usr_larch_educator'),
      file('file_larch_of_admin', 'crs_larch', 'usr_larch_admin'),
      { ...file('file_larch_old', 'crs_larch', 'usr_larch_student'), ...LONG_AGO() },
      personal('file_larch_self_student', 'usr_larch_student'),
      personal('file_larch_self_educator', 'usr_larch_educator'),
      personal('file_larch_self_admin', 'usr_larch_admin'),
      { ...personal('file_larch_self_old', 'usr_larch_classmate'), ...LONG_AGO() },
      institutional('file_larch_logo', 'usr_larch_admin'),
      { ...institutional('file_larch_logo_old', 'usr_larch_admin'), ...LONG_AGO() },
    ]),
    rows(t.lessonBlocks, [
      video('blk_larch', 'lsn_larch', 1),
      text('blk_larch_text', 'lsn_larch', 2),
      download('blk_larch_file', 'lsn_larch', 3, 'file_larch'),
    ]),
    rows(t.transcriptCues, [
      { id: 'cue_larch', lessonId: 'lsn_larch', atSeconds: 5, text: 'Larch cue' },
    ]),
    rows(t.lessonProgress, [
      {
        id: 'prg_larch',
        userId: 'usr_larch_student',
        lessonId: 'lsn_larch',
        positionSeconds: 90,
        updatedAt: '2026-05-19T10:00:00.000Z',
      },
    ]),
    rows(t.notes, [note('note_larch', 'usr_larch_student', 'lsn_larch')]),
    rows(t.gradingSchemes, [
      { id: 'gsc_larch', ...STANDARD_GRADING_SCHEME, createdAt: '2026-03-01T00:00:00.000Z' },
    ]),
    rows(t.gradeCategories, [
      { id: 'gcat_larch', courseId: 'crs_larch', name: 'Larch work', weight: 70 },
      { id: 'gcat_larch_spare', courseId: 'crs_larch', name: 'Larch extras', weight: 30 },
    ]),
    rows(t.gradeItems, [
      item('gitm_larch', 'crs_larch', 'gcat_larch', '2026-05-27'),
      item('gitm_larch_quiz', 'crs_larch', 'gcat_larch', '2026-05-12'),
      item('gitm_larch_spare', 'crs_larch', 'gcat_larch', '2026-06-10'),
    ]),
    rows(t.grades, [mark('grd_larch', 'usr_larch_student', 'gitm_larch_quiz', 6)]),
    rows(t.assignments, [collected('gitm_larch'), collected('gitm_larch_spare')]),
    rows(t.submissions, [handIn('sub_larch', 'gitm_larch', 'usr_larch_student')]),
    rows(t.submissionFiles, [{ fileId: 'file_larch_essay', submissionId: 'sub_larch' }]),
    rows(t.calendarEvents, [
      {
        ...event('cal_larch', 'crs_larch', 'lab', '2026-05-20'),
        unitId: 'unit_larch',
        lessonId: 'lsn_larch',
      },
      event('cal_larch_exam', 'crs_larch', 'exam', '2026-05-21'),
    ]),
    rows(t.activityEvents, [
      activity('act_larch', 'usr_larch_student', 'crs_larch', 'feedback', '2026-05-18'),
      {
        ...activity('act_larch_team', 'usr_larch_student', 'crs_larch', 'teamwork', '2026-05-17'),
        actorId: 'usr_larch_classmate',
      },
    ]),
    rows(t.notifications, [notification('ntf_larch', 'usr_larch_student', '2026-05-18')]),
    rows(t.jobs, [sweep('job_larch', 'usr_larch_student', 'crs_larch', NOW)]),
  ],
}

const BIRCH_ID = '3b3b3b3b-0000-4000-8000-000000000002'
export const birchAndWillow: Institution = {
  id: BIRCH_ID,
  name: 'Birch and Willow Institute',
  timeZone: 'America/Santiago',
  locale: 'es-CL',
  rows: [
    rows(t.users, [
      person('usr_birch_student', 'Bo Birch', 'learner'),
      { ...person('usr_birch_educator', 'Bea Birch', 'educator'), lastSeenAt: null },
      person('usr_birch_admin', 'Abe Birch', 'admin'),
      person('usr_willow_student', 'Wes Willow', 'learner'),
      person('usr_willow_educator', 'Win Willow', 'educator'),
      { ...person('usr_willow_newcomer', 'Zoe Willow', 'learner'), lastSeenAt: null },
      { ...person('usr_birch_leaver', 'Bix Birch', 'learner'), status: 'deactivated' },
      { ...person('usr_willow_leaver', 'Wyn Willow', 'admin'), status: 'deactivated' },
    ]),
    rows(t.sessions, [
      session('ses_birch', 'usr_birch_student'),
      session('ses_willow', 'usr_willow_educator'),
    ]),
    rows(t.accounts, [
      account('acc_birch', 'usr_birch_student'),
      account('acc_willow', 'usr_willow_student'),
    ]),
    rows(t.verifications, [verification('ver_birch'), verification('ver_willow')]),
    // For addresses nobody has: the throttle counts those too.
    rows(t.signInAttempts, [
      { key: '0-birch', attempts: 4, windowStartedAt: '2026-05-20T09:58:00.000Z' },
      { key: 'z-willow', attempts: 9, windowStartedAt: NOW },
    ]),
    rows(t.terms, [
      { id: 'trm_birch', name: 'Birch term', startsOn: '2026-03-02', endsOn: '2026-06-12' },
      { id: 'trm_willow', name: 'Willow term', startsOn: '2026-05-04', endsOn: '2026-09-25' },
    ]),
    rows(t.courses, [
      {
        id: 'crs_birch',
        termId: 'trm_birch',
        code: 'BIR110',
        name: 'Birch carving',
        catalogOrder: 0,
        publishedAt: '2026-03-02T09:00:00.000Z',
      },
      {
        id: 'crs_willow',
        termId: 'trm_willow',
        code: 'WIL120',
        name: 'Willow weaving',
        catalogOrder: 5,
        publishedAt: '2026-05-06T09:00:00.000Z',
      },
      { id: 'crs_willow_draft', termId: 'trm_willow', code: 'WIL130', name: 'Willow dyeing' },
    ]),
    rows(t.enrollments, [
      enrolled('enr_birch_1', 'usr_birch_student', 'crs_birch', 'student'),
      enrolled('enr_birch_2', 'usr_willow_student', 'crs_birch', 'ta'),
      enrolled('enr_birch_3', 'usr_birch_educator', 'crs_birch', 'instructor'),
      enrolled('enr_willow_1', 'usr_willow_student', 'crs_willow', 'student'),
      enrolled('enr_willow_2', 'usr_willow_educator', 'crs_willow', 'instructor'),
    ]),
    rows(t.units, [
      unit('unit_birch', 'crs_birch', 1),
      { ...unit('unit_birch_late', 'crs_birch', 2), ...after('unit_birch') },
      unit('unit_willow', 'crs_willow', 1),
      unit('unit_willow_more', 'crs_willow', 2),
    ]),
    rows(t.lessons, [
      lesson('lsn_birch', 'unit_birch', 1, 'video'),
      lesson('lsn_birch_quiz', 'unit_birch_late', 1, 'quiz'),
      lesson('lsn_willow', 'unit_willow', 1, 'practice'),
      lesson('lsn_willow_more', 'unit_willow', 2, 'reading'),
    ]),
    rows(t.files, [
      file('file_birch', 'crs_birch', 'usr_birch_educator'),
      file('file_birch_essay', 'crs_birch', 'usr_birch_student'),
      { ...file('file_birch_old', 'crs_birch', 'usr_birch_student'), ...LONG_AGO() },
      file('file_willow', 'crs_willow', 'usr_willow_student'),
      file('file_willow_waiting', 'crs_willow', 'usr_willow_student'),
      personal('file_birch_self', 'usr_birch_student'),
      { ...personal('file_willow_self_old', 'usr_willow_student'), ...LONG_AGO() },
      institutional('file_birch_logo', 'usr_birch_admin'),
      { ...institutional('file_willow_logo_old', 'usr_willow_leaver'), ...LONG_AGO() },
    ]),
    rows(t.lessonBlocks, [
      video('blk_birch', 'lsn_birch', 1),
      download('blk_birch_file', 'lsn_birch', 2, 'file_birch'),
      text('blk_willow', 'lsn_willow', 1),
      text('blk_willow_more', 'lsn_willow', 2),
    ]),
    rows(t.transcriptCues, [
      { id: 'cue_birch', lessonId: 'lsn_birch', atSeconds: 2, text: 'Birch cue' },
      { id: 'cue_birch_2', lessonId: 'lsn_birch', atSeconds: 9, text: 'Birch second cue' },
      { id: 'cue_willow', lessonId: 'lsn_willow', atSeconds: 4, text: 'Willow cue' },
    ]),
    rows(t.lessonProgress, [
      {
        id: 'prg_birch',
        userId: 'usr_birch_student',
        lessonId: 'lsn_birch',
        positionSeconds: 45,
        updatedAt: '2026-05-01T10:00:00.000Z',
      },
      {
        id: 'prg_willow',
        userId: 'usr_willow_student',
        lessonId: 'lsn_willow',
        positionSeconds: 300,
        updatedAt: '2026-05-20T09:00:00.000Z',
      },
    ]),
    rows(t.notes, [
      note('note_birch', 'usr_birch_student', 'lsn_birch'),
      note('note_willow', 'usr_willow_student', 'lsn_willow'),
    ]),
    rows(t.gradingSchemes, [
      { id: 'gsc_birch', ...PASS_OR_FAIL('Birch'), createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'gsc_willow', ...PASS_OR_FAIL('Willow'), createdAt: '2026-05-01T00:00:00.000Z' },
    ]),
    rows(t.gradeCategories, [
      { id: 'gcat_birch', courseId: 'crs_birch', name: 'Birch work', weight: 100 },
      { id: 'gcat_willow', courseId: 'crs_willow', name: 'Willow work', weight: 20 },
      { id: 'gcat_willow_exam', courseId: 'crs_willow', name: 'Willow exam', weight: 80 },
    ]),
    rows(t.gradeItems, [
      item('gitm_birch', 'crs_birch', 'gcat_birch', '2026-05-04'),
      item('gitm_birch_exam', 'crs_birch', 'gcat_birch', '2026-06-01'),
      item('gitm_willow', 'crs_willow', 'gcat_willow', '2026-06-15'),
      item('gitm_willow_exam', 'crs_willow', 'gcat_willow_exam', '2026-07-01'),
    ]),
    rows(t.grades, [
      mark('grd_birch', 'usr_birch_student', 'gitm_birch', 9),
      mark('grd_willow', 'usr_willow_student', 'gitm_willow', 3),
      mark('grd_willow_exam', 'usr_willow_student', 'gitm_willow_exam', 8),
    ]),
    rows(t.assignments, [
      { ...collected('gitm_birch'), latePolicy: 'until', lateUntil: '2026-05-25T23:59:00.000Z' },
      collected('gitm_willow'),
    ]),
    rows(t.submissions, [
      handIn('sub_birch', 'gitm_birch', 'usr_birch_student'),
      handIn('sub_willow', 'gitm_willow', 'usr_willow_student'),
      { ...handIn('sub_willow_2', 'gitm_willow', 'usr_willow_student'), attempt: 2 },
    ]),
    rows(t.submissionFiles, [
      { fileId: 'file_birch_essay', submissionId: 'sub_birch' },
      { fileId: 'file_willow', submissionId: 'sub_willow_2' },
    ]),
    rows(t.calendarEvents, [
      {
        ...event('cal_birch', 'crs_birch', 'lecture', '2026-05-19'),
        unitId: 'unit_birch',
        lessonId: 'lsn_birch',
      },
      event('cal_willow', 'crs_willow', 'lab', '2026-05-20'),
      event('cal_willow_due', 'crs_willow', 'assignment-due', '2026-05-22'),
    ]),
    rows(t.activityEvents, [
      activity('act_birch', 'usr_birch_student', 'crs_birch', 'overdue', '2026-05-02'),
      {
        ...activity('act_willow', 'usr_willow_student', 'crs_birch', 'teamwork', '2026-05-19'),
        actorId: 'usr_birch_student',
      },
      activity('act_willow_2', 'usr_willow_student', 'crs_willow', 'cohort', '2026-05-20'),
    ]),
    rows(t.notifications, [
      notification('ntf_birch', 'usr_birch_student', '2026-05-03'),
      { ...notification('ntf_birch_read', 'usr_birch_student', '2026-05-04'), readAt: NOW },
      notification('ntf_willow', 'usr_willow_student', '2026-05-20'),
    ]),
    // Not due yet: doing these would rightly change what is theirs.
    rows(t.jobs, [
      sweep('job_birch', 'usr_birch_student', 'crs_birch', '2026-05-20T10:05:00.000Z'),
      sweep('job_willow', 'usr_willow_student', 'crs_willow', '2026-05-21T03:00:00.000Z'),
    ]),
  ],
}

function person(id: string, name: string, role: 'learner' | 'educator' | 'admin') {
  const initials = name.replace(/[^A-Z]/g, '')
  const email = `${id}@example.test`
  // Seen just now, so that being seen again is not what an operation changes.
  return { id, name, initials, email, program: `${name}’s program`, role, lastSeenAt: NOW }
}
function session(id: string, userId: string) {
  return { id, userId, token: `token of ${id}`, expiresAt: new Date('2026-06-01T00:00:00.000Z') }
}
function account(id: string, userId: string) {
  // Reads as a hash, and is not the hash of anything.
  const password = `${'0'.repeat(32)}:${'0'.repeat(128)}`
  return { id, userId, accountId: userId, providerId: 'credential', password }
}
function verification(id: string) {
  const expiresAt = new Date('2026-06-01T00:00:00.000Z')
  return { id, identifier: `for ${id}`, value: `value of ${id}`, expiresAt }
}
function enrolled(
  id: string,
  userId: string,
  courseId: string,
  role: 'student' | 'ta' | 'instructor',
) {
  return { id, userId, courseId, role }
}
function unit(id: string, courseId: string, ordinal: number) {
  return { id, courseId, ordinal, title: `Title of ${id}` }
}
function after(unitId: string) {
  return { releaseKind: 'afterUnit' as const, releaseAfterUnitId: unitId }
}
function lesson(
  id: string,
  unitId: string,
  ordinal: number,
  kind: 'video' | 'reading' | 'practice' | 'quiz',
) {
  return { id, unitId, ordinal, kind, title: `Title of ${id}`, durationSeconds: 600 }
}
function file(id: string, courseId: string, uploadedBy: string) {
  const facts = { contentType: 'application/pdf', size: id.length }
  return { id, courseId, uploadedBy, name: `${id}.pdf`, ...facts }
}
function personal(id: string, personId: string) {
  const facts = { name: `${id}.png`, contentType: 'image/png', size: id.length }
  return { id, ownerKind: 'person' as const, personId, uploadedBy: personId, ...facts }
}
function institutional(id: string, uploadedBy: string) {
  const facts = { name: `${id}.png`, contentType: 'image/png', size: id.length }
  return { id, ownerKind: 'institution' as const, uploadedBy, ...facts }
}
function LONG_AGO() {
  return { createdAt: '2026-04-20T10:00:00.000Z' }
}
function video(id: string, lessonId: string, ordinal: number) {
  const data = { url: `https://video.example/${id}.mp4` }
  return { id, lessonId, ordinal, kind: 'video' as const, data }
}
function text(id: string, lessonId: string, ordinal: number) {
  return { id, lessonId, ordinal, kind: 'text' as const, data: { doc: said(`Words of ${id}`) } }
}
function download(id: string, lessonId: string, ordinal: number, fileId: string) {
  return { id, lessonId, ordinal, kind: 'file' as const, fileId, data: { title: `File of ${id}` } }
}
function note(id: string, userId: string, lessonId: string) {
  return { id, userId, lessonId, atSeconds: 7, body: `Body of ${id}` }
}
function PASS_OR_FAIL(name: string) {
  const bands = [
    { letter: `${name} pass`, min: 50, isPassing: true },
    { letter: `${name} fail`, min: 0, isPassing: false },
  ]
  return { name: `${name} scale`, bands }
}
function item(id: string, courseId: string, categoryId: string, due: string) {
  const dueAt = `${due}T23:59:00.000Z`
  return { id, courseId, categoryId, name: `Name of ${id}`, pointsPossible: 10, dueAt }
}
function mark(id: string, userId: string, gradeItemId: string, points: number) {
  return { id, userId, gradeItemId, points, feedback: `Feedback of ${id}` }
}
function collected(gradeItemId: string) {
  const accepts = { acceptsText: true, acceptsLink: true, acceptsFiles: true }
  return {
    gradeItemId,
    instructions: said(`Do ${gradeItemId}`),
    ...accepts,
    latePolicy: 'accept' as const,
  }
}
function handIn(id: string, gradeItemId: string, userId: string) {
  return { id, gradeItemId, userId, attempt: 1, body: said(`Work in ${id}`), submittedAt: NOW }
}
function event(
  id: string,
  courseId: string,
  kind: 'lecture' | 'lab' | 'exam' | 'assignment-due',
  day: string,
) {
  const at = { startsAt: `${day}T12:00:00.000Z`, endsAt: `${day}T13:00:00.000Z` }
  return { id, courseId, kind, title: `Title of ${id}`, ...at }
}
function activity(
  id: string,
  userId: string,
  courseId: string,
  kind: 'cohort' | 'feedback' | 'overdue' | 'teamwork',
  day: string,
) {
  return { id, userId, courseId, kind, body: `Body of ${id}`, occurredAt: `${day}T08:00:00.000Z` }
}
function notification(id: string, userId: string, day: string) {
  const occurredAt = `${day}T08:00:00.000Z`
  return { id, userId, kind: 'grade' as const, body: `Body of ${id}`, href: `/${id}`, occurredAt }
}
function sweep(id: string, actorId: string, courseId: string, dueAt: string) {
  return { id, actorId, kind: 'sweepFiles', input: { courseId }, dueAt }
}

/** Writes an institution's rows, each one owned by it where its table says who owns a row. */
export async function load(db: Database, { rows, ...institution }: Institution): Promise<void> {
  const { id, name } = institution
  const slug = name.toLowerCase().replace(/ /g, '-')
  await db.insert(t.organizations).values({ ...institution, slug })
  for (const [table, list] of rows) {
    const owner = 'orgId' in getTableColumns(table) ? { orgId: id } : {}
    await db.insert(table).values(list.map((row) => ({ ...row, ...owner })))
  }
}
