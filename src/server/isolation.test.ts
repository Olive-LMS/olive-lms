// @vitest-environment node
import { hashPassword } from 'better-auth/crypto'
import { eq } from 'drizzle-orm'
import { getTableConfig } from 'drizzle-orm/pg-core'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/files/[file]/route'
import { POST } from '@/app/api/files/route'
import { GET as readiness } from '@/app/api/health/ready/route'
import {
  accounts,
  courses,
  gradeCategories,
  gradeItems,
  lessonBlocks,
  organizations,
  sessions,
  submissions,
  terms,
  users,
} from '@/db/schema'
import { getJobQueue, type JobKinds } from '@/server/adapters/jobs'
import { createPostgresQueue } from '@/server/adapters/jobs/postgres'
import { getAuth } from '@/server/auth/auth'
import * as currentUser from '@/server/auth/current-user'
import * as lastSeen from '@/server/auth/last-seen'
import * as setup from '@/server/auth/setup'
import * as throttle from '@/server/auth/throttle'
import * as files from '@/server/files/files'
import * as health from '@/server/health/readiness'
import { startJobs } from '@/server/jobs'
import * as accountOperations from '@/server/operations/accounts'
import * as assignmentSettings from '@/server/operations/assignment-settings'
import * as fileOperations from '@/server/operations/files'
import * as gradeSetup from '@/server/operations/grade-setup'
import * as handIns from '@/server/operations/hand-in'
import * as progress from '@/server/operations/lesson-progress'
import * as lessonOperations from '@/server/operations/lessons'
import * as marks from '@/server/operations/marks'
import * as material from '@/server/operations/material'
import * as notes from '@/server/operations/notes'
import * as outline from '@/server/operations/outline'
import * as roster from '@/server/operations/roster'
import * as termOperations from '@/server/operations/terms'
import * as unitOperations from '@/server/operations/units'
import * as accountQueries from '@/server/queries/accounts'
import * as assessment from '@/server/queries/assessment'
import * as assignment from '@/server/queries/assignment'
import * as courseDetail from '@/server/queries/course-detail'
import * as courseList from '@/server/queries/course-list'
import * as dashboard from '@/server/queries/dashboard'
import * as enrollment from '@/server/queries/enrollment'
import * as gradebook from '@/server/queries/gradebook'
import * as institution from '@/server/queries/institution'
import * as lesson from '@/server/queries/lesson'
import * as notifications from '@/server/queries/notifications'
import * as planner from '@/server/queries/planner'
import * as taughtCourses from '@/server/queries/taught-courses'
import * as teachingQueries from '@/server/queries/teaching'
import * as termQueries from '@/server/queries/terms'
import * as teaching from '@/server/teaching/access'
import {
  crossings,
  foreignVersions,
  getDb,
  openInstitutions,
  rowOf,
  rowsOfBoth,
  TABLES,
  type Case,
  type Input,
} from '@/test/isolation'
import { findOperations, type Operation } from '@/test/operations'
import { NOW } from '@/test/two-institutions'

/**
 * Nothing one institution's people do may read, answer with or change what is
 * another's. `src/test/isolation.ts` says how that is told.
 *
 * Every function that reaches the database is found by reading the source, and
 * each one needs an entry here, so a new query fails this file until it has one.
 */

vi.mock('@/db/client', () => import('@/test/isolation'))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
// Next reads the fonts while it builds, and never runs the call.
vi.mock('next/font/local', () => ({ default: () => ({ variable: 'font' }) }))
vi.mock('next/headers', async () => {
  const { request } = await import('@/test/isolation')
  return { headers: async () => request.headers }
})
vi.mock('next/server', () => ({ connection: async () => {} }))
vi.mock('@/lib/env', () => ({
  getEnv: () => ({
    APP_URL: 'http://localhost:3000',
    AUTH_SECRET: 'a-secret-of-at-least-32-characters',
    UPLOAD_MAX_MB: 1,
  }),
}))
vi.mock('@/server/adapters/storage', async () => {
  const { record } = await import('@/test/isolation')
  return {
    getStorage: () => ({
      put: async (key: string) => record(`put ${key} into storage`),
      get: async (key: string) => {
        record(`got ${key} out of storage`)
        return new Blob([`Contents of ${key}`]).stream()
      },
      delete: async (key: string) => record(`deleted ${key} from storage`),
    }),
  }
})

const STUDENT = 'usr_larch_student'
const CLASSMATE = 'usr_larch_classmate'
const EDUCATOR = 'usr_larch_educator'
const ADMIN = 'usr_larch_admin'
const TEACHING = [EDUCATOR, ADMIN]
const EVERYONE = [STUDENT, EDUCATOR, ADMIN]
/** Deactivated, where everybody above is active. */
const LEAVER = 'usr_larch_leaver'
/** Larch's own. */
const ZONE = 'Asia/Dubai'
const PASSWORD = 'a-password-only-larch-uses'

const course = 'crs_larch'
const unit = 'unit_larch'
const lessonId = 'lsn_larch'
const itemId = 'gitm_larch'
const doc = JSON.stringify({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Written now' }] }],
})
/** An upload of this person's own that nothing has claimed. */
const uploadOf = (user: { id: string }) => user.id.replace('usr_larch', 'file_larch_of')
/** The same, belonging to the person rather than to a course. */
const ownUploadOf = (user: { id: string }) => user.id.replace('usr_larch', 'file_larch_self')

/** What a page takes from its address. A page that takes nothing needs no entry. */
const PAGES: Record<string, Input> = {
  '(learn)/courses/[course]/page.tsx': { course },
  '(learn)/courses/[course]/assignments/[item]/page.tsx': { course, item: itemId },
  '(learn)/courses/[course]/units/[unit]/lessons/[lesson]/page.tsx': {
    course,
    unit,
    lesson: lessonId,
  },
  '(learn)/grades/page.tsx': { course },
  '(learn)/planner/page.tsx': { view: 'week' },
  '(teach)/teaching/content/page.tsx': { course },
  '(teach)/teaching/content/[lesson]/page.tsx': { course, lesson: lessonId },
  '(teach)/teaching/grading/page.tsx': { course, item: itemId },
  '(teach)/teaching/grading/[item]/[student]/page.tsx': { course, item: itemId, student: STUDENT },
  '(teach)/teaching/roster/page.tsx': { course },
}

type Submission = Pick<Case, 'as' | 'readsAll'> & {
  fields: NonNullable<Case['sends']>
  /** Set for an action that ordinarily changes nothing. */
  isIdle?: boolean
}
const taught = (fields: Input | ((user: { id: string }) => Input)): Submission => ({
  as: TEACHING,
  fields: (user) => ({
    courseId: course,
    ...(typeof fields === 'function' ? fields(user) : fields),
  }),
})
const learnt = (fields: Input): Submission => ({ as: [STUDENT], fields })

const newLesson = { title: 'New', subtitle: '', kind: 'reading', length: '5' }
const DETAILS = {
  title: 'New',
  subtitle: '',
  kind: 'reading',
  durationSeconds: 300,
  required: true,
} as const
const newItem = { name: 'New', points: '10', due: '2026-06-20', categoryId: 'gcat_larch' }
const newTerm = { name: 'New', startsOn: '2026-08-01', endsOn: '2026-12-01' }
const newCourse = { code: 'NEW1', name: 'New', termId: 'trm_larch' }

/** What each action's form sends. */
const ACTIONS: Record<string, Record<string, Submission>> = {
  'admin/term-actions.ts': {
    addTerm: { as: [ADMIN], fields: newTerm },
    updateTerm: { as: [ADMIN], fields: { ...newTerm, termId: 'trm_larch' } },
  },
  'auth/actions.ts': {
    signIn: {
      as: [STUDENT],
      fields: { email: `${STUDENT}@example.test`, password: PASSWORD },
      readsAll: 'an address is looked up before anyone knows whose it is',
    },
    signOut: { as: [STUDENT], fields: {} },
    setUp: {
      as: [STUDENT],
      fields: {
        institution: 'New',
        timeZone: 'Asia/Dubai',
        locale: 'en',
        name: 'New',
        email: 'new@example.test',
        password: PASSWORD,
      },
      readsAll: 'it is refused once anybody at all has an account',
      isIdle: true,
    },
  },
  'learning/assignment-actions.ts': {
    handIn: learnt({
      itemId: 'gitm_larch_spare',
      attempt: '1',
      body: doc,
      fileId: 'file_larch_of_student',
    }),
  },
  'learning/lesson-actions.ts': {
    completeLesson: learnt({ lessonId }),
    reopenLesson: learnt({ lessonId }),
    savePosition: learnt({ lessonId, seconds: '120' }),
    addNote: learnt({ lessonId, body: 'New', atSeconds: '3' }),
    updateNote: learnt({ lessonId, noteId: 'note_larch', body: 'New' }),
    deleteNote: learnt({ lessonId, noteId: 'note_larch' }),
  },
  'teaching/assignment-actions.ts': {
    saveAssignment: taught({
      itemId: 'gitm_larch_quiz',
      acceptsText: 'on',
      late: 'accept',
      instructions: doc,
    }),
    stopCollecting: taught({ itemId: 'gitm_larch_spare' }),
  },
  'teaching/content-actions.ts': {
    addUnit: taught({ title: 'New', release: `after:${unit}` }),
    updateUnit: taught({ unitId: 'unit_larch_spare', title: 'New', release: `after:${unit}` }),
    moveUnit: taught({ unitId: unit, direction: 'down' }),
    deleteUnit: taught({ unitId: 'unit_larch_spare' }),
    addLesson: taught({ unitId: unit, ...newLesson }),
    updateLesson: taught({ lessonId, ...newLesson }),
    moveLesson: taught({ lessonId, direction: 'down' }),
    deleteLesson: taught({ lessonId: 'lsn_larch_spare' }),
  },
  'teaching/course-actions.ts': {
    createCourse: { as: TEACHING, fields: newCourse },
    updateCourse: taught(newCourse),
    publishCourse: taught({}),
    unpublishCourse: taught({}),
  },
  'teaching/grading-actions.ts': {
    addCategory: taught({ name: 'New', weight: '10' }),
    updateCategory: taught({ categoryId: 'gcat_larch', name: 'New', weight: '10' }),
    deleteCategory: taught({ categoryId: 'gcat_larch_spare' }),
    addItem: taught(newItem),
    updateItem: taught({ itemId, ...newItem }),
    deleteItem: taught({ itemId: 'gitm_larch_spare' }),
    saveMarks: taught({
      itemId: 'gitm_larch_quiz',
      [`mark:${STUDENT}`]: '7',
      [`feedback:${STUDENT}`]: 'New',
      [`was:${STUDENT}`]: '6',
      [`wasFeedback:${STUDENT}`]: 'Feedback of grd_larch',
    }),
  },
  'teaching/material-actions.ts': {
    addBlock: taught((user) => ({ lessonId, kind: 'file', title: 'New', fileId: uploadOf(user) })),
    updateBlock: taught((user) => ({
      lessonId,
      blockId: 'blk_larch_file',
      version: '1',
      kind: 'file',
      title: 'New',
      fileId: uploadOf(user),
    })),
    moveBlock: taught({ lessonId, blockId: 'blk_larch', direction: 'down' }),
    deleteBlock: taught({ lessonId, blockId: 'blk_larch' }),
    saveTranscript: taught({ lessonId, transcript: '0:03 New' }),
  },
  'teaching/roster-actions.ts': {
    enrollPeople: taught({ role: 'student', emails: 'usr_larch_newcomer@example.test' }),
    removePerson: taught({ userId: STUDENT }),
  },
}

const theCourse = (id = course) => rowOf(courses, id)

const download = (file: string) =>
  GET(new Request('http://localhost:3000'), { params: Promise.resolve({ file }) })
const ofCourse = (input: Input) => ({ ownerKind: 'course', courseId: input.course! }) as const
const ofPerson = (personId: string) => ({ ownerKind: 'person', personId }) as const
const ofInstitution = { ownerKind: 'institution' } as const
const newFile = () => ({
  name: 'new.txt',
  contentType: 'text/plain',
  size: 5,
  body: new Blob(['hello']).stream(),
})

/**
 * The handlers and everything the pages and actions are built from.
 *
 * `given` is what the function trusts its caller to have checked. The pages,
 * actions and handlers are what prove that their callers do: nothing they are
 * told can be `given`.
 */
const FUNCTIONS: Record<string, Record<string, Case>> = {
  'src/app/api/files/[file]/route.ts': {
    GET: {
      as: EVERYONE,
      sends: { file: 'file_larch' },
      call: (_, input) => download(input.file!),
    },
  },
  'src/app/api/files/route.ts': {
    POST: {
      as: EVERYONE,
      sends: { course },
      writes: true,
      call: (_, input) =>
        POST(
          new Request(`http://localhost:3000/api/files?course=${input.course}`, {
            method: 'POST',
            body: 'hello',
            headers: { 'x-file-name': 'new.txt', 'content-length': '5' },
          }),
        ),
    },
  },
  'src/server/adapters/jobs/index.ts': {
    getJobQueue: {
      as: EVERYONE,
      given: { course },
      writes: true,
      call: (user, input) =>
        getDb().transaction((tx) =>
          getJobQueue().enqueue(tx, {
            kind: 'sweepFiles',
            actor: user,
            input: { courseId: input.course! },
          }),
        ),
    },
  },
  'src/server/adapters/jobs/postgres.ts': {
    createPostgresQueue: {
      as: [STUDENT],
      readsAll: 'a worker takes the jobs of every institution',
      writes: true,
      // Nobody asks for this, so it goes the same whoever `as` names.
      call: async () => {
        const done: unknown[] = []
        const handler = async (...told: unknown[]) => void done.push(told)
        await createPostgresQueue<JobKinds>(getDb)
          .start({ sweepFiles: handler }, () => NOW)
          .stop(60_000)
        return done
      },
    },
  },
  // Nobody has to be signed in for either, and what they read belongs to no institution.
  'src/app/api/health/ready/route.ts': {
    GET: { as: [STUDENT], call: () => readiness() },
  },
  'src/server/health/readiness.ts': {
    checkReadiness: { as: [STUDENT], call: () => health.checkReadiness() },
  },
  'src/server/auth/current-user.ts': {
    getCurrentUser: { as: EVERYONE, call: () => currentUser.getCurrentUser() },
    requireUser: { as: EVERYONE, call: () => currentUser.requireUser() },
    requireRole: { as: TEACHING, call: () => currentUser.requireRole('educator', 'admin') },
  },
  'src/server/auth/last-seen.ts': {
    recordSeen: {
      as: EVERYONE,
      writes: true,
      // Everyone was last seen at NOW, so this has to be past the interval.
      call: async (user) =>
        lastSeen.recordSeen(await rowOf(users, user.id), '2026-05-20T10:31:00.000Z'),
    },
  },
  'src/server/auth/setup.ts': {
    // Both answer false here, because somebody has an account.
    needsSetup: {
      as: [STUDENT],
      readsAll: 'it asks whether anybody at all has an account',
      call: async () => !(await setup.needsSetup()),
    },
    createInstitution: {
      as: [STUDENT],
      readsAll: 'it is refused once anybody at all has an account',
      call: async () =>
        !(await setup.createInstitution({
          institution: 'New',
          timeZone: 'Asia/Dubai',
          locale: 'en',
          name: 'New',
          email: 'new@example.test',
          password: PASSWORD,
        })),
    },
  },
  'src/server/auth/throttle.ts': {
    allowAttempt: {
      as: [STUDENT],
      sends: { email: `${STUDENT}@example.test` },
      call: (_, input) => throttle.allowAttempt(input.email!, new Date(NOW)),
    },
    clearAttempts: {
      as: [STUDENT],
      sends: { email: `${STUDENT}@example.test` },
      call: (_, input) => throttle.clearAttempts(input.email!),
    },
  },
  'src/server/files/files.ts': {
    mayUpload: {
      as: EVERYONE,
      sends: { course },
      call: (user, input) => files.mayUpload(user, ofCourse(input)),
    },
    storeFile: {
      as: EVERYONE,
      given: { course },
      writes: true,
      call: (user, input) => files.storeFile(user, { owner: ofCourse(input), ...newFile() }, NOW),
    },
    readableFile: {
      as: EVERYONE,
      sends: { file: 'file_larch' },
      call: (user, input) => files.readableFile(user, input.file!, NOW),
    },
    claimFiles: {
      as: EVERYONE,
      given: { course },
      sends: (user) => ({ file: uploadOf(user) }),
      call: (user, input) => files.claimFiles(getDb(), user, ofCourse(input), [input.file!]),
    },
    sweepFiles: {
      as: [STUDENT],
      sends: { course },
      writes: true,
      call: (user, input) => files.sweepFiles(user, ofCourse(input), NOW),
    },
  },
  'src/server/jobs/index.ts': {
    startJobs: {
      as: [STUDENT],
      readsAll: 'a worker takes the jobs of every institution',
      writes: true,
      call: () => startJobs().stop(60_000),
    },
  },
  'src/server/operations/assignment-settings.ts': {
    saveAssignment: {
      as: TEACHING,
      sends: { course, itemId: 'gitm_larch_quiz' },
      writes: true,
      call: (user, input) =>
        assignmentSettings.saveAssignment(
          user,
          {
            courseId: input.course!,
            itemId: input.itemId!,
            accepts: { text: true, link: false, files: false },
            late: { policy: 'until', until: '2026-05-30' },
            maxAttempts: 2,
            instructions: JSON.parse(doc),
          },
          NOW,
        ),
    },
    stopCollecting: {
      as: TEACHING,
      sends: { course, itemId: 'gitm_larch_spare' },
      writes: true,
      call: (user, input) =>
        assignmentSettings.stopCollecting(
          user,
          { courseId: input.course!, itemId: input.itemId! },
          NOW,
        ),
    },
  },
  'src/server/operations/grade-setup.ts': {
    addCategory: {
      as: TEACHING,
      sends: { course },
      writes: true,
      call: (user, input) =>
        gradeSetup.addCategory(user, { courseId: input.course!, name: 'New', weight: 10 }, NOW),
    },
    updateCategory: {
      as: TEACHING,
      sends: { course, categoryId: 'gcat_larch' },
      writes: true,
      call: (user, input) =>
        gradeSetup.updateCategory(
          user,
          { courseId: input.course!, categoryId: input.categoryId!, name: 'New', weight: 10 },
          NOW,
        ),
    },
    deleteCategory: {
      as: TEACHING,
      sends: { course, categoryId: 'gcat_larch_spare' },
      writes: true,
      call: (user, input) =>
        gradeSetup.deleteCategory(
          user,
          { courseId: input.course!, categoryId: input.categoryId! },
          NOW,
        ),
    },
    addItem: {
      as: TEACHING,
      sends: { course, categoryId: 'gcat_larch' },
      writes: true,
      call: (user, input) =>
        gradeSetup.addItem(
          user,
          {
            courseId: input.course!,
            name: 'New',
            categoryId: input.categoryId!,
            pointsPossible: 10,
            due: '2026-06-20',
          },
          NOW,
        ),
    },
    updateItem: {
      as: TEACHING,
      sends: { course, itemId, categoryId: 'gcat_larch_spare' },
      writes: true,
      call: (user, input) =>
        gradeSetup.updateItem(
          user,
          {
            courseId: input.course!,
            itemId: input.itemId!,
            name: 'New',
            categoryId: input.categoryId!,
            pointsPossible: 10,
            due: '2026-06-20',
          },
          NOW,
        ),
    },
    deleteItem: {
      as: TEACHING,
      sends: { course, itemId: 'gitm_larch_spare' },
      writes: true,
      call: (user, input) =>
        gradeSetup.deleteItem(user, { courseId: input.course!, itemId: input.itemId! }, NOW),
    },
  },
  'src/server/operations/files.ts': {
    uploadFile: {
      as: EVERYONE,
      sends: (user) => ({ person: user.id }),
      writes: true,
      call: (user, input) =>
        fileOperations.uploadFile(user, { owner: ofPerson(input.person!), ...newFile() }, NOW),
    },
  },
  'src/server/operations/hand-in.ts': {
    handIn: {
      as: [STUDENT],
      sends: (user) => ({ itemId: 'gitm_larch_spare', file: uploadOf(user) }),
      writes: true,
      call: (user, input) =>
        handIns.handIn(
          user,
          {
            itemId: input.itemId!,
            attempt: 1,
            body: JSON.parse(doc),
            link: null,
            fileIds: [input.file!],
          },
          NOW,
        ),
    },
  },
  'src/server/operations/lesson-progress.ts': {
    completeLesson: {
      as: [STUDENT, EDUCATOR],
      sends: { lessonId },
      writes: true,
      call: (user, input) => progress.completeLesson(user, { lessonId: input.lessonId! }, NOW),
    },
    reopenLesson: {
      as: [STUDENT],
      sends: { lessonId },
      writes: true,
      call: (user, input) => progress.reopenLesson(user, { lessonId: input.lessonId! }, NOW),
    },
    savePosition: {
      as: [STUDENT, EDUCATOR],
      sends: { lessonId },
      writes: true,
      call: (user, input) =>
        progress.savePosition(user, { lessonId: input.lessonId!, seconds: 120 }, NOW),
    },
  },
  'src/server/operations/accounts.ts': {
    deactivateAccount: {
      as: [ADMIN],
      sends: { userId: STUDENT },
      writes: true,
      call: (user, input) =>
        accountOperations.deactivateAccount(user, { userId: input.userId! }, NOW),
    },
    reactivateAccount: {
      as: [ADMIN],
      sends: { userId: LEAVER },
      writes: true,
      call: (user, input) =>
        accountOperations.reactivateAccount(user, { userId: input.userId! }, NOW),
    },
  },
  'src/server/operations/lessons.ts': {
    addLesson: {
      as: TEACHING,
      sends: { course, unit },
      writes: true,
      call: (user, input) =>
        lessonOperations.addLesson(
          user,
          { courseId: input.course!, unitId: input.unit!, details: DETAILS },
          NOW,
        ),
    },
    updateLesson: {
      as: TEACHING,
      sends: { course, lessonId },
      writes: true,
      call: (user, input) =>
        lessonOperations.updateLesson(
          user,
          { courseId: input.course!, lessonId: input.lessonId!, details: DETAILS },
          NOW,
        ),
    },
    moveLesson: {
      as: TEACHING,
      sends: { course, lessonId },
      writes: true,
      call: (user, input) =>
        lessonOperations.moveLesson(
          user,
          { courseId: input.course!, lessonId: input.lessonId!, direction: 'down' },
          NOW,
        ),
    },
    deleteLesson: {
      as: TEACHING,
      sends: { course, lessonId: 'lsn_larch_spare' },
      writes: true,
      call: (user, input) =>
        lessonOperations.deleteLesson(
          user,
          { courseId: input.course!, lessonId: input.lessonId! },
          NOW,
        ),
    },
  },
  'src/server/operations/material.ts': {
    addBlock: {
      as: TEACHING,
      sends: (user) => ({ course, lessonId, file: uploadOf(user) }),
      writes: true,
      call: (user, input) =>
        material.addBlock(
          user,
          {
            courseId: input.course!,
            lessonId: input.lessonId!,
            block: { kind: 'file', fileId: input.file!, title: 'New' },
          },
          NOW,
        ),
    },
    updateBlock: {
      as: TEACHING,
      sends: (user) => ({ course, lessonId, blockId: 'blk_larch_file', file: uploadOf(user) }),
      writes: true,
      call: (user, input) =>
        material.updateBlock(
          user,
          {
            courseId: input.course!,
            lessonId: input.lessonId!,
            blockId: input.blockId!,
            version: 1,
            block: { kind: 'file', fileId: input.file!, title: 'New' },
          },
          NOW,
        ),
    },
    moveBlock: {
      as: TEACHING,
      sends: { course, lessonId, blockId: 'blk_larch' },
      writes: true,
      call: (user, input) =>
        material.moveBlock(
          user,
          {
            courseId: input.course!,
            lessonId: input.lessonId!,
            blockId: input.blockId!,
            direction: 'down',
          },
          NOW,
        ),
    },
    deleteBlock: {
      as: TEACHING,
      sends: { course, lessonId, blockId: 'blk_larch' },
      writes: true,
      call: (user, input) =>
        material.deleteBlock(
          user,
          { courseId: input.course!, lessonId: input.lessonId!, blockId: input.blockId! },
          NOW,
        ),
    },
    saveTranscript: {
      as: TEACHING,
      sends: { course, lessonId },
      writes: true,
      call: (user, input) =>
        material.saveTranscript(
          user,
          { courseId: input.course!, lessonId: input.lessonId!, transcript: '0:03 New' },
          NOW,
        ),
    },
  },
  'src/server/operations/marks.ts': {
    saveMarks: {
      as: TEACHING,
      sends: { course, itemId: 'gitm_larch_quiz', student: STUDENT, newlyMarked: CLASSMATE },
      writes: true,
      call: (user, input) =>
        marks.saveMarks(
          user,
          {
            courseId: input.course!,
            itemId: input.itemId!,
            marks: {
              [input.student!]: {
                points: 7,
                feedback: 'New',
                was: { points: 6, feedback: 'Feedback of grd_larch' },
              },
              [input.newlyMarked!]: {
                points: 3,
                feedback: '',
                was: { points: null, feedback: '' },
              },
            },
          },
          NOW,
        ),
    },
  },
  'src/server/operations/notes.ts': {
    addNote: {
      as: [STUDENT, EDUCATOR],
      sends: { lessonId },
      writes: true,
      call: (user, input) =>
        notes.addNote(user, { lessonId: input.lessonId!, body: 'New', atSeconds: 3 }, NOW),
    },
    updateNote: {
      as: [STUDENT],
      sends: { lessonId, noteId: 'note_larch' },
      writes: true,
      call: (user, input) =>
        notes.updateNote(
          user,
          { lessonId: input.lessonId!, noteId: input.noteId!, body: 'New' },
          NOW,
        ),
    },
    deleteNote: {
      as: [STUDENT],
      sends: { lessonId, noteId: 'note_larch' },
      writes: true,
      call: (user, input) =>
        notes.deleteNote(user, { lessonId: input.lessonId!, noteId: input.noteId! }, NOW),
    },
  },
  'src/server/operations/outline.ts': {
    editOutline: {
      as: TEACHING,
      given: { course },
      call: (_, input) => outline.editOutline(input.course!, async () => 'edited'),
    },
    unitsOf: {
      as: TEACHING,
      given: { course },
      call: (_, input) => outline.unitsOf(getDb(), input.course!),
    },
    lessonsOf: {
      as: TEACHING,
      given: { unit },
      call: (_, input) => outline.lessonsOf(getDb(), input.unit!),
    },
    number: {
      as: TEACHING,
      given: { first: 'blk_larch_file', second: 'blk_larch' },
      writes: true,
      call: (_, input) => outline.number(getDb(), lessonBlocks, [input.first!, input.second!]),
    },
    lessonIn: {
      as: TEACHING,
      given: { course },
      sends: { lessonId },
      call: async (_, input) =>
        (await outline.lessonIn(getDb(), input.course!, input.lessonId!)) ?? null,
    },
    hasStudentWork: {
      as: TEACHING,
      given: { lessonId },
      call: (_, input) => outline.hasStudentWork(getDb(), input.lessonId!),
    },
  },
  'src/server/operations/units.ts': {
    addUnit: {
      as: TEACHING,
      sends: { course, after: unit },
      writes: true,
      call: (user, input) =>
        unitOperations.addUnit(
          user,
          {
            courseId: input.course!,
            title: 'New',
            release: { kind: 'afterUnit', unitId: input.after! },
          },
          NOW,
        ),
    },
    updateUnit: {
      as: TEACHING,
      sends: { course, unit: 'unit_larch_spare', after: unit },
      writes: true,
      call: (user, input) =>
        unitOperations.updateUnit(
          user,
          {
            courseId: input.course!,
            unitId: input.unit!,
            title: 'New',
            release: { kind: 'afterUnit', unitId: input.after! },
          },
          NOW,
        ),
    },
    moveUnit: {
      as: TEACHING,
      sends: { course, unit },
      writes: true,
      call: (user, input) =>
        unitOperations.moveUnit(
          user,
          { courseId: input.course!, unitId: input.unit!, direction: 'down' },
          NOW,
        ),
    },
    deleteUnit: {
      as: TEACHING,
      sends: { course, unit: 'unit_larch_spare' },
      writes: true,
      call: (user, input) =>
        unitOperations.deleteUnit(user, { courseId: input.course!, unitId: input.unit! }, NOW),
    },
  },
  'src/server/operations/roster.ts': {
    enrollPeople: {
      as: TEACHING,
      sends: { course, email: 'usr_larch_newcomer@example.test' },
      writes: true,
      call: (user, input) =>
        roster.enrollPeople(
          user,
          { courseId: input.course!, role: 'student', emails: [input.email!] },
          NOW,
        ),
    },
    removePerson: {
      as: TEACHING,
      sends: { course, userId: STUDENT },
      writes: true,
      call: (user, input) =>
        roster.removePerson(user, { courseId: input.course!, userId: input.userId! }, NOW),
    },
  },
  'src/server/operations/terms.ts': {
    addTerm: {
      as: [ADMIN],
      writes: true,
      call: (user) => termOperations.addTerm(user, newTerm, NOW),
    },
    updateTerm: {
      as: [ADMIN],
      sends: { termId: 'trm_larch' },
      writes: true,
      call: (user, input) =>
        termOperations.updateTerm(user, { termId: input.termId!, ...newTerm }, NOW),
    },
  },
  'src/server/queries/accounts.ts': {
    managedAccount: {
      as: [ADMIN],
      sends: { userId: STUDENT },
      call: (user, input) => accountQueries.managedAccount(user, input.userId!),
    },
  },
  'src/server/queries/assessment.ts': {
    assessmentFor: {
      as: [STUDENT],
      given: { course },
      call: async (user, input) => assessment.assessmentFor(await theCourse(input.course), user.id),
    },
    classAssessment: {
      as: TEACHING,
      given: { course },
      call: async (_, input) => assessment.classAssessment(await theCourse(input.course)),
    },
  },
  'src/server/queries/assignment.ts': {
    getAssignments: {
      as: [STUDENT],
      given: { course },
      call: (user, input) => assignment.getAssignments(user.id, input.course!, NOW),
    },
    getAttempts: {
      as: TEACHING,
      given: { itemId, student: STUDENT },
      call: async (_, input) =>
        assignment.getAttempts(await rowOf(gradeItems, input.itemId!), input.student!),
    },
    getAssignment: {
      as: [STUDENT, EDUCATOR],
      sends: { course, itemId },
      call: (user, input) => assignment.getAssignment(user.id, input.course!, input.itemId!, NOW),
    },
    openAssignment: {
      as: [STUDENT, EDUCATOR],
      sends: { itemId },
      call: (user, input) => assignment.openAssignment(user, input.itemId!),
    },
  },
  'src/server/queries/course-detail.ts': {
    getCourseDetail: {
      as: [STUDENT, EDUCATOR],
      sends: { course },
      call: (user, input) => courseDetail.getCourseDetail(user.id, input.course!, NOW, ZONE),
    },
  },
  'src/server/queries/course-list.ts': {
    getCourseList: {
      as: [STUDENT, EDUCATOR],
      call: (user) => courseList.getCourseList(user.id, NOW, ZONE),
    },
  },
  'src/server/queries/dashboard.ts': {
    getDashboard: {
      as: [STUDENT, EDUCATOR],
      call: (user) => dashboard.getDashboard(user.id, NOW, ZONE),
    },
  },
  'src/server/queries/enrollment.ts': {
    openLesson: {
      as: [STUDENT, EDUCATOR],
      sends: { lessonId },
      call: (user, input) => enrollment.openLesson(user, input.lessonId!, NOW),
    },
    enrolledCourses: {
      as: [STUDENT, EDUCATOR],
      call: (user) => enrollment.enrolledCourses(user.id),
    },
    isEnrolled: {
      as: [STUDENT, EDUCATOR],
      sends: { course },
      call: (user, input) => enrollment.isEnrolled(user.id, input.course!),
    },
    courseStandings: {
      as: [STUDENT],
      given: { course },
      call: (user, input) => enrollment.courseStandings([input.course!], user.id, NOW),
    },
    courseStanding: {
      as: [STUDENT],
      given: { course },
      call: (user, input) => enrollment.courseStanding(input.course!, user.id, NOW),
    },
  },
  'src/server/queries/gradebook.ts': {
    defaultGradebookCourseId: {
      as: [STUDENT],
      call: (user) => gradebook.defaultGradebookCourseId(user.id),
    },
    getGradebook: {
      as: [STUDENT],
      sends: { course },
      call: (user, input) => gradebook.getGradebook(user.id, input.course!, NOW, ZONE),
    },
  },
  'src/server/queries/institution.ts': {
    getInstitutionSettings: {
      as: EVERYONE,
      call: (user) => institution.getInstitutionSettings(user.orgId),
    },
  },
  'src/server/queries/lesson.ts': {
    getLesson: {
      as: [STUDENT, EDUCATOR],
      sends: { course, unit, lessonId },
      call: (user, input) =>
        lesson.getLesson(user.id, input.course!, input.unit!, input.lessonId!, NOW),
    },
    getBlocks: {
      as: [STUDENT],
      given: { lessonId },
      call: (_, input) => lesson.getBlocks(input.lessonId!),
    },
  },
  'src/server/queries/notifications.ts': {
    countUnread: { as: [STUDENT], call: (user) => notifications.countUnread(user.id) },
    getNotifications: {
      as: [STUDENT],
      call: (user) => notifications.getNotifications(user.id, NOW, ZONE),
    },
  },
  'src/server/queries/planner.ts': {
    getPlanner: {
      as: [STUDENT, EDUCATOR],
      call: (user) => planner.getPlanner(user.id, NOW, ZONE, { view: 'week' }),
    },
  },
  'src/server/queries/teaching.ts': {
    getTeachingOverview: {
      as: TEACHING,
      given: { course },
      call: async (_, input) =>
        teachingQueries.getTeachingOverview([await theCourse(input.course)]),
    },
    getTerms: { as: [ADMIN], call: (user) => teachingQueries.getTerms(user.orgId) },
    getOutline: {
      as: TEACHING,
      given: { course },
      call: (_, input) => teachingQueries.getOutline(input.course!, ZONE),
    },
    getMaterial: {
      as: TEACHING,
      given: { course },
      sends: { lessonId },
      call: (_, input) => teachingQueries.getMaterial(input.course!, input.lessonId!),
    },
    getRoster: {
      as: TEACHING,
      given: { course },
      call: (_, input) => teachingQueries.getRoster(input.course!),
    },
    getMarkbook: {
      as: TEACHING,
      given: { course },
      call: async (_, input) => teachingQueries.getMarkbook(await theCourse(input.course)),
    },
    getCollection: {
      as: TEACHING,
      given: { itemId },
      call: async (_, input) =>
        teachingQueries.getCollection(await rowOf(gradeItems, input.itemId!)),
    },
  },
  'src/server/queries/terms.ts': {
    currentTerm: {
      as: [STUDENT],
      given: { course },
      call: async (_, input) => termQueries.currentTerm([await theCourse(input.course)], NOW, ZONE),
    },
  },
  'src/server/queries/taught-courses.ts': {
    taughtCourses: { as: TEACHING, call: (user) => taughtCourses.taughtCourses(user) },
    taughtCourse: {
      as: TEACHING,
      sends: { course },
      call: (user, input) => taughtCourses.taughtCourse(user, input.course!),
    },
  },
  'src/server/teaching/access.ts': {
    requireTaughtCourse: {
      as: TEACHING,
      sends: { course },
      call: (_, input) => teaching.requireTaughtCourse(input.course!),
    },
  },
}

/**
 * What handles files again, on those that belong to a person or the
 * institution. Above, each is tried on a course's, except for `uploadFile`.
 */
const OTHER_FILES: Record<string, Case> = {
  'GET, for a person’s': {
    as: EVERYONE,
    sends: (user) => ({ file: ownUploadOf(user) }),
    call: (_, input) => download(input.file!),
  },
  'GET, for the institution’s': {
    as: EVERYONE,
    sends: { file: 'file_larch_logo' },
    call: (_, input) => download(input.file!),
  },
  'readableFile, for a person’s': {
    as: EVERYONE,
    sends: (user) => ({ file: ownUploadOf(user) }),
    call: (user, input) => files.readableFile(user, input.file!, NOW),
  },
  'readableFile, for the institution’s': {
    as: EVERYONE,
    sends: { file: 'file_larch_logo' },
    call: (user, input) => files.readableFile(user, input.file!, NOW),
  },
  'claimFiles, for a person’s': {
    as: EVERYONE,
    sends: (user) => ({ file: ownUploadOf(user) }),
    call: (user, input) => files.claimFiles(getDb(), user, ofPerson(user.id), [input.file!]),
  },
  'claimFiles, for the institution’s': {
    as: [ADMIN],
    sends: { file: 'file_larch_logo' },
    call: (user, input) => files.claimFiles(getDb(), user, ofInstitution, [input.file!]),
  },
  'sweepFiles, for everybody’s': {
    as: [STUDENT],
    writes: true,
    call: (user) => files.sweepFiles(user, { ownerKind: 'person' }, NOW),
  },
  'sweepFiles, for the institution’s': {
    as: [ADMIN],
    writes: true,
    call: (user) => files.sweepFiles(user, ofInstitution, NOW),
  },
  'uploadFile, for the institution': {
    as: [ADMIN],
    writes: true,
    call: (user) => fileOperations.uploadFile(user, { owner: ofInstitution, ...newFile() }, NOW),
  },
}

/** Reaches the database without asking it anything. */
const NOT_QUERIES = ['src/server/auth/auth.ts getAuth']

/** Whom each group of pages is for. */
const readersOf = (file: string) =>
  file.startsWith('(teach)') ? TEACHING : file.startsWith('(admin)') ? [ADMIN] : [STUDENT]

/** How to try an operation, or null when nothing here says how. */
function caseFor({ file, name, kind, run }: Operation): Case | null {
  switch (kind) {
    case 'page': {
      const page = file.replace('src/app/', '')
      const takesNothing = run.length === 0 || page.endsWith('layout.tsx')
      const sends = PAGES[page] ?? (takesNothing ? {} : null)
      if (!sends) return null
      const render = run as unknown as (props: object) => Promise<unknown>
      return {
        as: readersOf(page),
        sends,
        readsAll:
          page === '(auth)/setup/page.tsx' ? 'it asks whether anybody has an account' : undefined,
        call: (_, input) =>
          render({ params: Promise.resolve(input), searchParams: Promise.resolve(input) }),
      }
    }
    case 'action': {
      const submission = ACTIONS[file.replace('src/server/', '')]?.[name]
      if (!submission) return null
      const { as, fields, readsAll, isIdle } = submission
      const submit = run as unknown as (previous: object, form: FormData) => Promise<unknown>
      return {
        as,
        sends: fields,
        readsAll,
        writes: !isIdle,
        call: (_, input) => {
          const form = new FormData()
          for (const [field, value] of Object.entries(input)) form.set(field, value)
          return submit({}, form)
        },
      }
    }
    default:
      return FUNCTIONS[file]?.[name] ?? null
  }
}

const operations = await findOperations()
const nameOf = ({ file, name }: Operation) => `${file} ${name}`
const queries = operations.filter((operation) => !NOT_QUERIES.includes(nameOf(operation)))

beforeAll(async () => {
  const password = await hashPassword(PASSWORD)
  await openInstitutions(EVERYONE, async (userId) => {
    await getDb()
      .insert(accounts)
      .values({
        id: userId.replace('usr', 'acc'),
        userId,
        accountId: userId,
        providerId: 'credential',
        password,
      })
    const { headers } = await getAuth().api.signInEmail({
      body: { email: `${userId}@example.test`, password: PASSWORD },
      returnHeaders: true,
    })
    await getDb()
      .update(sessions)
      .set({ id: userId.replace('usr', 'ses') })
      .where(eq(sessions.userId, userId))
    const cookies = headers.getSetCookie().map((cookie) => cookie.split(';')[0])
    return new Headers({ cookie: cookies.join('; ') })
  })
})

describe('the operations', () => {
  it('are each tried here', () => {
    const untried = queries.filter((operation) => !caseFor(operation)).map(nameOf)
    expect(untried, 'Say how to try each of these, in this file.').toEqual([])
  })

  it('are all still there', () => {
    const found = new Set(operations.map(nameOf))
    const named = [
      ...NOT_QUERIES,
      ...Object.keys(PAGES).map((page) => `src/app/${page} default`),
      ...Object.entries(ACTIONS).flatMap(([file, actions]) =>
        Object.keys(actions).map((name) => `src/server/${file} ${name}`),
      ),
      ...Object.entries(FUNCTIONS).flatMap(([file, functions]) =>
        Object.keys(functions).map((name) => `${file} ${name}`),
      ),
    ]
    expect(named.filter((name) => !found.has(name))).toEqual([])
  })

  it('take nothing as checked when it comes from a request', () => {
    const trusting = queries.filter((o) => o.kind !== 'function' && caseFor(o)?.given)
    expect(trusting.map(nameOf)).toEqual([])
  })
})

describe('the two institutions', () => {
  it('have rows in every table, on both sides of each other', async () => {
    for (const table of TABLES) {
      if (table === organizations) continue
      const { name, columns } = getTableConfig(table)
      const rows = await rowsOfBoth(table)
      const theirs = rows.filter((r) => r.isTheirs).map((r) => r.row)
      const ours = rows.filter((r) => !r.isTheirs).map((r) => r.row)
      expect(ours.length, `Larch has no ${name}`).toBeGreaterThan(0)
      expect(theirs.length, `Birch and Willow has too few ${name}`).toBeGreaterThan(1)
      const key = columns.find((column) => column.primary)!.name
      const [low, ...rest] = [...rows].sort((a, b) =>
        String(a.row[key]) < String(b.row[key]) ? -1 : 1,
      )
      expect(low!.isTheirs, `The first of the ${name} is Larch’s`).toBe(true)
      expect(rest.at(-1)!.isTheirs, `The last of the ${name} is Larch’s`).toBe(true)
    }
  })
})

describe('nobody reaches another institution through', () => {
  it.each(queries.filter(caseFor).map((o) => [nameOf(o), o] as const))(
    '%s',
    async (_, operation) => {
      expect(await crossings(caseFor(operation)!)).toEqual([])
    },
    // Dozens of runs each, which a busy machine can take a while over.
    60_000,
  )
})

describe('nobody reaches another institution’s files through', () => {
  it.each(Object.entries(OTHER_FILES))(
    '%s',
    async (_, operation) => expect(await crossings(operation)).toEqual([]),
    60_000,
  )
})

describe('a query that forgets whose rows it wants', () => {
  const attempt = (call: Case['call'], rest: Partial<Case> = {}) =>
    crossings({ as: [ADMIN], call, ...rest })

  it('is caught returning theirs', async () => {
    const found = await attempt(() => getDb().select().from(terms))
    expect(found.join('\n')).toMatch(/was answered/)
    expect(found.join('\n')).toMatch(/read .*trm_birch/)
  })

  it('is caught reading theirs, whatever it answers', async () => {
    const found = await attempt(async () => void (await getDb().select().from(terms)))
    expect(found.join('\n')).not.toMatch(/was answered/)
    expect(found.join('\n')).toMatch(/read .*trm_willow/)
  })

  it('is caught counting theirs', async () => {
    const found = await attempt(() => getDb().$count(submissions))
    expect(found.join('\n')).toMatch(/was answered 4 and not 1/)
  })

  it('is caught changing theirs', async () => {
    const found = await attempt(() => getDb().update(courses).set({ tagline: 'Mine' }))
    expect(found.join('\n')).toMatch(/changed or deleted courses .*crs_willow/)
  })

  it('is caught finding theirs by id', async () => {
    const found = await attempt((_, input) => rowsWithId(input.id!), {
      sends: { id: 'gcat_larch' },
    })
    expect(found).not.toEqual([])
    expect(found.every((line) => /gcat_(birch|willow)/.test(line))).toBe(true)
  })
  const rowsWithId = (id: string) =>
    getDb().select().from(gradeCategories).where(eq(gradeCategories.id, id))
})

describe('what a request sends', () => {
  it('is tried with each of their ids in turn, and then all of them', () => {
    expect(
      foreignVersions({ termId: 'trm_larch', after: 'after:unit_larch_late', 'mark:x': '1' }),
    ).toEqual([
      { termId: 'trm_birch', after: 'after:unit_larch_late', 'mark:x': '1' },
      { termId: 'trm_willow', after: 'after:unit_larch_late', 'mark:x': '1' },
      ...['unit_birch', 'unit_birch_late', 'unit_willow', 'unit_willow_more'].map((id) => ({
        termId: 'trm_larch',
        after: `after:${id}`,
        'mark:x': '1',
      })),
      { termId: 'trm_birch', after: 'after:unit_birch', 'mark:x': '1' },
    ])
  })
})
