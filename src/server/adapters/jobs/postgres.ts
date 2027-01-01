import { inspect } from 'node:util'
import { and, eq, getTableColumns, inArray, isNull, lte, sql } from 'drizzle-orm'
import type { Database } from '@/db/client'
import { jobs, users } from '@/db/schema'
import type { JobHandler, JobInputs, JobQueue } from '../types'

type TakenJob = typeof jobs.$inferSelect

/** How often a job is tried before it is given up on. */
export const MAX_ATTEMPTS = 6

/** How long a job waits after failing: 15 seconds, then four times longer each time. */
export const retryDelayMs = (attempt: number): number => 15_000 * 4 ** (attempt - 1)

const DEFAULTS = {
  /** How many jobs one process runs at once. */
  concurrency: 4,
  /** How long an idle process waits before it looks again. */
  pollMs: 1_000,
  /** How long a job is left alone after a sign of life from whoever runs it. */
  leaseMs: 60_000,
}

/**
 * Time is the database's, because every process has to agree on when a job is
 * due and their own clocks may not.
 */
const fromNow = (ms: number) => sql`now() + ${ms} * interval '1 millisecond'`

/** True only while the job is still held from the taking of it that `job` came from. */
const held = (job: TakenJob) => and(eq(jobs.id, job.id), eq(jobs.attempts, job.attempts))

/**
 * A queue in the `jobs` table. It uses single statements and ordinary
 * transactions, and nothing that belongs to one connection, so it works through
 * a pooler that hands out a connection for each transaction.
 */
export function createPostgresQueue<Kinds extends JobInputs<Kinds>>(
  /** Called each time, so that making a queue connects to nothing. */
  database: () => Database,
  options: Partial<typeof DEFAULTS> = {},
): JobQueue<Kinds> {
  const { concurrency, pollMs, leaseMs } = { ...DEFAULTS, ...options }

  /** Takes jobs that are due, passing over any that another process is taking. */
  async function take(kinds: string[], limit: number): Promise<TakenJob[]> {
    const db = database()
    const due = db.$with('due').as(
      db
        .select({ id: jobs.id })
        .from(jobs)
        .where(and(isNull(jobs.failedAt), inArray(jobs.kind, kinds), lte(jobs.dueAt, sql`now()`)))
        .orderBy(jobs.dueAt, jobs.id)
        .limit(limit)
        .for('update', { skipLocked: true }),
    )
    return db
      .with(due)
      .update(jobs)
      .set({ attempts: sql`${jobs.attempts} + 1`, dueAt: fromNow(leaseMs) })
      .from(due)
      .where(eq(jobs.id, due.id))
      .returning(getTableColumns(jobs))
  }

  const moveDue = async (job: TakenJob, ms: number) => {
    await database()
      .update(jobs)
      .set({ dueAt: fromNow(ms) })
      .where(held(job))
  }

  async function perform(job: TakenJob, handler: JobHandler<object>, now: string): Promise<void> {
    // A last attempt that failed would have been given up on, so this one never ended.
    if (job.attempts > MAX_ATTEMPTS) {
      throw new Error('The process running it stopped before its last attempt was over')
    }
    const [actor] = await database()
      .select({ id: users.id, orgId: users.orgId, role: users.role })
      .from(users)
      .where(and(eq(users.id, job.actorId), eq(users.orgId, job.orgId)))
    if (!actor) throw new Error('Nobody in its institution has the id it is done as')

    const write = await handler(actor, job.input, now)
    await database().transaction(async (tx) => {
      // First, so that nothing is written for a job somebody else has taken since.
      const done = await tx.delete(jobs).where(held(job)).returning({ id: jobs.id })
      if (done.length === 0) throw new Error('It was taken again before it was done')
      await write?.(tx)
    })
  }

  async function recordFailure(job: TakenJob, error: unknown): Promise<void> {
    const givenUp = job.attempts >= MAX_ATTEMPTS
    const { id, orgId, kind, attempts } = job
    // The error itself can quote what people typed, so it stays in the database.
    console.error(JSON.stringify({ jobId: id, orgId, kind, attempts, givenUp }))
    await database()
      .update(jobs)
      .set({
        lastError: inspect(error).slice(0, 4000),
        ...(givenUp ? { failedAt: sql`now()` } : { dueAt: fromNow(retryDelayMs(attempts)) }),
      })
      .where(held(job))
  }

  return {
    async enqueue(tx, { kind, actor, input }) {
      await tx
        .insert(jobs)
        .values({ orgId: actor.orgId, actorId: actor.id, kind: String(kind), input })
    },

    start(handlers, now) {
      const handlerFor = new Map(Object.entries(handlers) as [string, JobHandler<object>][])
      /** Each job being run, and what to call to stop keeping it from others. */
      const running = new Map<Promise<void>, { job: TakenJob; letGo: () => void }>()
      let stopping = false
      let wake = () => {}

      const wait = (ms: number) =>
        new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, ms)
          wake = () => {
            clearTimeout(timer)
            resolve()
          }
          if (stopping) wake()
        })

      function run(job: TakenJob): void {
        const renewal = setInterval(() => {
          moveDue(job, leaseMs).catch((error) => console.error('A job could not be held', error))
        }, leaseMs / 3)
        const letGo = () => clearInterval(renewal)
        const work = perform(job, handlerFor.get(job.kind)!, now())
          .finally(letGo)
          .catch((error) => recordFailure(job, error))
          // Left as it is, it comes round again when its time is up.
          .catch((error) => console.error('A failed job could not be recorded', error))
          .finally(() => {
            running.delete(work)
            wake()
          })
        running.set(work, { job, letGo })
      }

      const looking = (async () => {
        while (!stopping) {
          const free = concurrency - running.size
          try {
            const taken = free > 0 ? await take([...handlerFor.keys()], free) : []
            taken.forEach(run)
            // A full batch may have left more behind it.
            if (taken.length < free || free === 0) await wait(pollMs)
          } catch (error) {
            console.error('Jobs could not be looked for', error)
            await wait(pollMs * 10)
          }
        }
      })()

      return {
        async stop(graceMs) {
          stopping = true
          wake()
          await looking
          let timer: NodeJS.Timeout | undefined
          const grace = new Promise((resolve) => (timer = setTimeout(resolve, graceMs)))
          await Promise.race([Promise.all(running.keys()), grace])
          clearTimeout(timer)
          await Promise.all(
            [...running.values()].map(({ job, letGo }) => {
              letGo()
              return moveDue(job, 0)
            }),
          )
        },
      }
    },
  }
}
