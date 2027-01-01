// @vitest-environment node
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type AddressInfo, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

/**
 * Puts an in-process database on a port, so that a command run as its own
 * process can connect to it. Lets anyone in, and takes one message at a time.
 */
async function listen(db: PGlite): Promise<Server> {
  const ready = Buffer.from([0x52, 0, 0, 0, 8, 0, 0, 0, 0, 0x5a, 0, 0, 0, 5, 0x49])
  const server = createServer((socket) => {
    let received = Buffer.alloc(0)
    let started = false
    let answered = Promise.resolve()

    socket.on('data', (chunk) => {
      received = Buffer.concat([received, chunk])
      // Only the first message, the startup one, has no byte naming its type.
      for (;;) {
        const head = started ? 1 : 0
        if (received.length < head + 4) break
        const length = head + received.readInt32BE(head)
        if (received.length < length) break
        const message = received.subarray(0, length)
        received = received.subarray(length)
        if (!started) {
          started = true
          socket.write(ready)
        } else if (message[0] === 0x58) {
          socket.end()
        } else {
          answered = answered.then(async () => {
            socket.write(await db.execProtocolRaw(message))
          })
        }
      }
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return server
}

let db: PGlite
let server: Server
let folder: string

beforeEach(async () => {
  db = new PGlite()
  server = await listen(db)
  folder = mkdtempSync(path.join(tmpdir(), 'olive-migrate-'))
  mkdirSync(path.join(folder, 'meta'))
})

afterEach(async () => {
  server.close()
  await db.close()
  rmSync(folder, { recursive: true, force: true })
})

function writeMigrations(migrations: Record<string, string>): void {
  const entries = Object.entries(migrations).map(([tag, statement], idx) => {
    // Each opens the same way, as real ones do.
    writeFileSync(
      path.join(folder, `${tag}.sql`),
      `SET lock_timeout = '5s';--> statement-breakpoint\n${statement}`,
    )
    return { idx, version: '7', when: idx + 1, tag, breakpoints: true }
  })
  writeFileSync(path.join(folder, 'meta/_journal.json'), JSON.stringify({ entries }))
}

/** The documented command, with its output piped, as it is in CI and in a container. */
function migrate(): Promise<{ status: number | null; output: string }> {
  const { port } = server.address() as AddressInfo
  const child = spawn('pnpm', ['--silent', 'db:migrate', folder], {
    env: { ...process.env, DATABASE_URL: `postgres://olive:olive@127.0.0.1:${port}/postgres` },
  })
  let output = ''
  child.stdout.on('data', (data) => (output += data))
  child.stderr.on('data', (data) => (output += data))
  return new Promise((resolve) => child.on('close', (status) => resolve({ status, output })))
}

const CREATE = 'CREATE TABLE "notes" ("id" integer);'
const BROKEN = 'ALTER TABLE "no_such_table" ADD COLUMN "a" text;'

describe('pnpm db:migrate with its output piped', { timeout: 120_000 }, () => {
  it('applies the migrations and exits with 0', async () => {
    writeMigrations({ '0000_notes': CREATE })

    expect(await migrate()).toEqual({ status: 0, output: 'The database is up to date.\n' })
    expect((await db.query('select * from notes')).rows).toEqual([])
  })

  it('says what Postgres said about which migration, and exits with 1', async () => {
    writeMigrations({ '0000_notes': CREATE, '0001_broken': BROKEN })

    const { status, output } = await migrate()

    expect(status).toBe(1)
    expect(output).toContain('Migration 0001_broken failed.')
    expect(output).toContain('relation "no_such_table" does not exist')
    expect(output).toContain('Code: 42P01')
    expect(output).toContain(`Statement: ${BROKEN}`)
  })

  it('names the new migration, not one the database already has', async () => {
    writeMigrations({ '0000_notes': CREATE })
    await migrate()
    writeMigrations({ '0000_notes': CREATE, '0001_broken': BROKEN })

    const { status, output } = await migrate()

    expect(status).toBe(1)
    expect(output).toContain('Migration 0001_broken failed.')
  })

  it('leaves a database that a newer release has migrated as it is, and exits with 1', async () => {
    writeMigrations({ '0000_notes': CREATE })
    await migrate()
    await db.query('update drizzle.__drizzle_migrations set created_at = 9')
    writeMigrations({ '0000_notes': 'CREATE TABLE "more" ("id" integer);' })

    const { status, output } = await migrate()

    expect(status).toBe(1)
    expect(output).toMatch(/has 1 migration that this release does not know/)
    expect((await db.query(`select to_regclass('more') as more`)).rows).toEqual([{ more: null }])
  })
})
