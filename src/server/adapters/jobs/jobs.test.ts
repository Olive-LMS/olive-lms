// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { eq, sql } from 'drizzle-orm'
import { drizzle as overPglite } from 'drizzle-orm/pglite'
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator'
import { drizzle as overPostgres } from 'drizzle-orm/postgres-js'
import { migrate as migratePostgres } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Database } from '@/db/client'
import * as schema from '@/db/schema'
import { jobs, organizations, terms, users } from '@/db/schema'
import type { Actor } from '@/server/operations/operation'
import type { JobHandler, RunningJobs } from '../types'
import { createPostgresQueue, MAX_ATTEMPTS, retryDelayMs } from './postgres'

/**
 * The queue against Postgres in this process, and against a server as well when
 * there is one: `docker compose up -d --wait postgres`, and then
 * `POSTGRES_TEST_URL=postgres://olive:olive@localhost:5433/olive`. The checks on
 * a pull request always set it.
 *
 * In this process there is one connection, so two workers never really meet.
 * Only the server can show them taking jobs at the same moment.
 */
const SERVER = process.env.POSTGRES_TEST_URL
const migrationsFolder = 'src/db/migrations'

/** One process's connection to the database, and what its dying does to that. */
type Connection = { db: Database; cut: () => Promise<void> }
type Backend = { connect: () => Connection; close: () => Promise<void> }

async function inProcess(): Promise<Backend> {
  const pglite = new PGlite()
  await migratePglite(overPglite(pglite), { migrationsFolder })
  return {
    connect() {
      let isCut = false
      const alive = new Proxy(pglite, {
        get(target, name) {
          const member = Reflect.get(target, name)
          if (typeof member !== 'function') return member
          return (...given: unknown[]) => {
            if (isCut) return Promise.reject(new Error('The connection is cut'))
            return member.apply(target, given)
          }
        },
      })
      const db = overPglite(alive, { schema }) as unknown as Database
      return { db, cut: async () => void (isCut = true) }
    },
    close: () => pglite.close(),
  }
}

async function onServer(): Promise<Backend> {
  const url = new URL(SERVER!)
  const admin = postgres(url.href, { max: 1 })
  const name = `olive_jobs_${randomUUID().replaceAll('-', '')}`
  await admin`create database ${admin(name)}`
  url.pathname = `/${name}`
  const quiet = { onnotice: () => {} }
  const first = postgres(url.href, { max: 1, ...quiet })
  await migratePostgres(overPostgres(first), { migrationsFolder })
  await first.end()
  return {
    connect() {
      const client = postgres(url.href, { max: 6, ...quiet })
      const db = overPostgres(client, { schema }) as Database
      return { db, cut: () => client.end({ timeout: 0 }) }
    },
    async close() {
      await admin`drop database ${admin(name)} with (force)`
      await admin.end()
    },
  }
}

const ALDER = '11111111-0000-4000-8000-000000000001'
const ROWAN = '22222222-0000-4000-8000-000000000002'
const alma: Actor = { id: 'usr_alma', orgId: ALDER, role: 'educator' }
const rita: Actor = { id: 'usr_rita', orgId: ROWAN, role: 'admin' }
const NOW = '2026-11-01T05:30:07.250Z'

type Kinds = { note: { label: string }; other: { count: number } }
type Call = { actor: Actor; label: string; now: string }

const backends = [
  { name: 'in this process', open: inProcess, isServer: false },
  ...(SERVER ? [{ name: 'on a server', open: onServer, isServer: true }] : []),
]

it('is tested against a server whenever the checks run on a pull request', () => {
  expect(Boolean(SERVER) || !process.env.CI).toBe(true)
})

describe('waiting after a failure', () => {
  it('is longer each time, and over an hour before the last attempt', () => {
    const delays = Array.from({ length: MAX_ATTEMPTS - 1 }, (_, i) => retryDelayMs(i + 1) / 1000)
    expect(delays).toEqual([15, 60, 240, 960, 3840])
  })
})

// Longer than usual, because a busy machine can keep several workers waiting.
describe.each(backends)('the job queue $name', { timeout: 60_000 }, ({ open, isServer }) => {
  let backend: Backend
  let db: Database
  let calls: Call[]
  let started: { running: RunningJobs; connection: Connection }[]
  let errors: ReturnType<typeof vi.spyOn>

  beforeAll(async () => {
    backend = await open()
    db = backend.connect().db
  })
  afterAll(() => backend.close())

  beforeEach(async () => {
    errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    calls = []
    started = []
    await db.delete(organizations)
    await db.insert(organizations).values([
      { id: ALDER, name: 'Alder', slug: 'alder' },
      { id: ROWAN, name: 'Rowan', slug: 'rowan' },
    ])
    await db.insert(users).values(
      [alma, rita].map((actor) => ({
        ...actor,
        name: actor.id,
        initials: 'X',
        email: `${actor.id}@example.test`,
      })),
    )
  })
  afterEach(async () => {
    await Promise.all(
      started.map(async ({ running, connection }) => {
        await running.stop(0).catch(() => {})
        await connection.cut()
      }),
    )
    errors.mockRestore()
  })

  const queue = createPostgresQueue<Kinds>(() => db)
  const add = (label: string, actor = alma, tx = db) =>
    queue.enqueue(tx, { kind: 'note', actor, input: { label } })

  /** A process running jobs, with a connection of its own. */
  function worker(
    note: JobHandler<Kinds['note']> = async () => {},
    options: { concurrency?: number; leaseMs?: number } = {},
  ) {
    const connection = backend.connect()
    const running = createPostgresQueue<Kinds>(() => connection.db, {
      pollMs: 20,
      ...options,
    }).start(
      {
        note: async (actor, input, now) => {
          calls.push({ actor, label: input.label, now })
          return note(actor, input, now)
        },
        other: async () => {},
      },
      () => NOW,
    )
    started.push({ running, connection })
    return { ...running, die: connection.cut }
  }

  /** Lets time pass for every job there is. */
  const pass = (seconds: number) =>
    db.update(jobs).set({ dueAt: sql`${jobs.dueAt} - ${seconds} * interval '1 second'` })
  const until = (check: () => Promise<void> | void) =>
    vi.waitFor(check, { timeout: 30_000, interval: 20 })
  const untilEmpty = () => until(async () => expect(await db.$count(jobs)).toBe(0))
  const labels = () => calls.map((call) => call.label).sort()
  /** Time enough for a worker to look several times over. */
  const aWhile = () => new Promise((resolve) => setTimeout(resolve, 300))

  /** A promise to hold a handler on, and the means to let it go. */
  function gate() {
    let open = () => {}
    const opened = new Promise<void>((resolve) => (open = resolve))
    return { open, opened }
  }

  describe('adding a job', () => {
    it('runs it once the transaction commits, and not before', async () => {
      worker()
      await db.transaction(async (tx) => {
        await add('in time', alma, tx)
        await aWhile()
        expect(calls).toEqual([])
      })
      await untilEmpty()
      await aWhile()
      expect(labels()).toEqual(['in time'])
    })

    it('never runs it when the transaction rolls back', async () => {
      worker()
      await expect(
        db.transaction(async (tx) => {
          await add('undone', alma, tx)
          throw new Error('changed my mind')
        }),
      ).rejects.toThrow('changed my mind')
      await add('kept')
      await untilEmpty()
      await aWhile()
      expect(labels()).toEqual(['kept'])
    })

    it('runs it as whoever it is for, in their institution, with their role by then', async () => {
      await add('of Alder')
      await add('of Rowan', rita)
      await db.update(users).set({ role: 'learner' }).where(eq(users.id, alma.id))
      await db.update(users).set({ status: 'deactivated' }).where(eq(users.id, rita.id))
      worker()
      await untilEmpty()
      expect(calls.sort((a, b) => a.label.localeCompare(b.label))).toEqual([
        { label: 'of Alder', now: NOW, actor: { ...alma, role: 'learner' } },
        { label: 'of Rowan', now: NOW, actor: rita },
      ])
    })

    it('runs nothing as somebody who is not in the institution it belongs to', async () => {
      await add('crossed', { ...rita, orgId: ALDER })
      worker()
      await until(async () => {
        const [job] = await db.select().from(jobs)
        expect(job!.lastError).toMatch(/Nobody in its institution/)
      })
      expect(calls).toEqual([])
    })
  })

  describe('several workers', () => {
    it('run each job once between them', async () => {
      const expected = Array.from({ length: 37 }, (_, i) => `job ${i}`)
      for (const label of expected) await add(label)
      for (const concurrency of [1, 4, 7]) worker(async () => {}, { concurrency })
      await untilEmpty()
      expect(labels()).toEqual([...expected].sort())
    })

    it('leave alone a kind they do not know', async () => {
      await db.insert(jobs).values({ orgId: ALDER, actorId: alma.id, kind: 'newer', input: {} })
      await add('known')
      worker()
      await until(() => expect(labels()).toEqual(['known']))
      await aWhile()
      expect(await db.select().from(jobs)).toMatchObject([{ kind: 'newer', attempts: 0 }])
    })

    it.runIf(isServer)('pass over a job another is taking, without waiting for it', async () => {
      await add('held')
      await add('free')
      const other = backend.connect()
      const [locked, finished] = [gate(), gate()]
      const holding = other.db.transaction(async (tx) => {
        await tx
          .select()
          .from(jobs)
          .where(sql`${jobs.input} ->> 'label' = 'held'`)
          .for('update')
        locked.open()
        await finished.opened
      })
      await locked.opened
      worker()
      await until(() => expect(labels()).toEqual(['free']))
      finished.open()
      await holding
      await untilEmpty()
      expect(labels()).toEqual(['free', 'held'])
      await other.cut()
    })
  })

  describe('a job that fails', () => {
    it('is tried again after a wait, until it works', async () => {
      await add('third time lucky')
      worker(async () => {
        if (calls.length < 3) throw new Error(`failure ${calls.length}`)
      })
      await until(async () => {
        expect(await db.select().from(jobs)).toMatchObject([
          { attempts: 1, failedAt: null, lastError: expect.stringContaining('failure 1') },
        ])
      })
      await pass(13)
      await aWhile()
      expect(calls).toHaveLength(1)
      await pass(2)
      await until(() => expect(calls).toHaveLength(2))
      await until(async () => {
        const [job] = await db.select().from(jobs)
        expect(job!.lastError).toContain('failure 2')
      })
      await pass(50)
      await aWhile()
      expect(calls).toHaveLength(2)
      await pass(10)
      await untilEmpty()
      expect(calls).toHaveLength(3)
    })

    it('is given up on after its last attempt, and kept with the reason', async () => {
      await add('hopeless')
      worker(async () => {
        throw new Error('no such relay', { cause: new Error(`attempt ${calls.length}`) })
      })
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        await until(async () => {
          const [job] = await db.select().from(jobs)
          expect(job!.lastError).toContain(`attempt ${attempt}`)
        })
        await pass(100_000)
      }
      await aWhile()
      expect(calls).toHaveLength(MAX_ATTEMPTS)
      const [job] = await db.select().from(jobs)
      expect(job).toMatchObject({ attempts: MAX_ATTEMPTS, failedAt: expect.any(String) })
    })

    it('is logged without what it was told or what went wrong', async () => {
      await add('a private label')
      worker(async () => {
        throw new Error('a private message')
      })
      await until(() => expect(errors).toHaveBeenCalled())
      const line = JSON.parse(String(errors.mock.calls[0]![0]))
      expect(line).toEqual({
        jobId: expect.stringMatching(/^job_/),
        orgId: ALDER,
        kind: 'note',
        attempts: 1,
        givenUp: false,
      })
    })
  })

  describe('a process that dies', () => {
    it('leaves its job to another, once it has been silent long enough', async () => {
      await add('survivor')
      const { opened } = gate()
      const first = worker(() => opened)
      await until(() => expect(calls).toHaveLength(1))
      await first.die()

      worker()
      await pass(50)
      await aWhile()
      expect(calls).toHaveLength(1)
      await pass(10)
      await untilEmpty()
      expect(labels()).toEqual(['survivor', 'survivor'])
    })

    it('does not take a job round for ever by dying of it', async () => {
      await add('poison')
      await db.update(jobs).set({ attempts: MAX_ATTEMPTS })
      worker()
      await until(async () => {
        const [job] = await db.select().from(jobs)
        expect(job!.failedAt).not.toBeNull()
      })
      expect(calls).toEqual([])
    })
  })

  describe('what a handler writes', () => {
    const term = (id: string) => async (tx: Database) => {
      await tx
        .insert(terms)
        .values({ id, orgId: ALDER, name: id, startsOn: '2026-08-31', endsOn: '2026-12-18' })
    }

    it('is saved with the job being done, or not at all', async () => {
      await add('writes')
      worker(async () => async (tx) => {
        await term(`trm_${calls.length}`)(tx)
        if (calls.length === 1) throw new Error('after writing')
      })
      await until(async () => {
        const [job] = await db.select().from(jobs)
        expect(job!.lastError).toContain('after writing')
      })
      expect(await db.$count(terms)).toBe(0)
      await pass(15)
      await untilEmpty()
      expect(await db.select().from(terms)).toMatchObject([{ id: 'trm_2' }])
    })

    it('is thrown away when another worker has taken the job since', async () => {
      await add('slow')
      const { open: letGo, opened } = gate()
      const slow = async () => {
        await opened
        return term('trm_slow')
      }
      // One at a time, or it would take its own job again.
      worker(slow, { concurrency: 1 })
      await until(() => expect(calls).toHaveLength(1))
      await pass(60)
      worker(async () => term('trm_quick'))
      await untilEmpty()
      letGo()
      await until(() => expect(errors).toHaveBeenCalled())
      expect(await db.select().from(terms)).toMatchObject([{ id: 'trm_quick' }])
      expect(await db.$count(jobs)).toBe(0)
    })
  })

  describe('a job that takes long', () => {
    it('is kept from others for as long as its process is alive', async () => {
      await add('long')
      const { open: letGo, opened } = gate()
      // One at a time, or its taking the job again would move the time as well.
      worker(() => opened, { leaseMs: 1500, concurrency: 1 })
      await until(() => expect(calls).toHaveLength(1))
      const [before] = await db.select().from(jobs)
      await until(async () => {
        const [job] = await db.select().from(jobs)
        expect(Date.parse(job!.dueAt)).toBeGreaterThan(Date.parse(before!.dueAt))
      })
      letGo()
      await untilEmpty()
    })
  })

  describe('stopping', () => {
    it('waits for what is running, and takes nothing more', async () => {
      await add('last')
      const { open: letGo, opened } = gate()
      // One at a time, so that it is not already looking when told to stop.
      const stopping = worker(() => opened, { concurrency: 1 })
      await until(() => expect(calls).toHaveLength(1))
      const stopped = stopping.stop(60_000)
      await add('too late')
      letGo()
      await stopped
      expect(labels()).toEqual(['last'])
      expect(await db.select().from(jobs)).toMatchObject([{ input: { label: 'too late' } }])
    })

    it('gives back what does not finish in time, for another to take at once', async () => {
      await add('endless')
      const { opened } = gate()
      const stopping = worker(() => opened)
      await until(() => expect(calls).toHaveLength(1))
      await stopping.stop(50)
      worker()
      await untilEmpty()
      expect(labels()).toEqual(['endless', 'endless'])
    })
  })
})
