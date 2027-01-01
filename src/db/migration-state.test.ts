// @vitest-environment node
import { PGlite } from '@electric-sql/pglite'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { describeMismatch, getMigrationState, type MigrationState } from './migration-state'
import journal from './migrations/meta/_journal.json'

const last = journal.entries.at(-1)!

describe('the migrations of this release', () => {
  it('are each later than the one before, or Drizzle would pass over them', () => {
    const times = journal.entries.map(({ when }) => when)
    expect(times).toEqual([...new Set(times)].sort((a, b) => a - b))
  })
})

describe('comparing them with what the database has', () => {
  let db: ReturnType<typeof drizzle>
  let whenEmpty: MigrationState

  beforeAll(async () => {
    db = drizzle(new PGlite())
    whenEmpty = await getMigrationState(db)
    await migrate(db, { migrationsFolder: 'src/db/migrations' })
  })
  // Each test changes what has been applied, and none sees another's change.
  beforeEach(async () => void (await db.execute(sql`begin`)))
  afterEach(async () => void (await db.execute(sql`rollback`)))

  it('finds every one pending in an empty database', () => {
    expect(whenEmpty).toEqual({ pending: journal.entries.map(({ tag }) => tag), unknown: 0 })
  })

  it('finds no difference once they have been applied', async () => {
    expect(await getMigrationState(db)).toEqual({ pending: [], unknown: 0 })
  })

  it('finds the one that is missing', async () => {
    await db.execute(sql`delete from drizzle.__drizzle_migrations where created_at = ${last.when}`)
    expect(await getMigrationState(db)).toEqual({ pending: [last.tag], unknown: 0 })
  })

  it('counts those of a newer release', async () => {
    await db.execute(sql`insert into drizzle.__drizzle_migrations (hash, created_at)
      values ('a', ${last.when + 1}), ('b', ${last.when + 2})`)
    expect(await getMigrationState(db)).toEqual({ pending: [], unknown: 2 })
  })

  it('does not take a database it cannot read for an empty one', async () => {
    await db.execute(sql`create role stranger`)
    await db.execute(sql`set local role stranger`)
    await expect(getMigrationState(db)).rejects.toMatchObject({
      cause: { message: 'permission denied for schema drizzle' },
    })
  })
})

describe('saying what to do', () => {
  it('says nothing when the two match', () => {
    expect(describeMismatch({ pending: [], unknown: 0 })).toBeNull()
  })

  it('asks for the migrations to be applied', () => {
    expect(describeMismatch({ pending: ['0004_files', '0005_zone'], unknown: 0 })).toMatch(
      /missing 2 migrations, starting with 0004_files\. Run `migrate`/,
    )
  })

  it('asks for the newer release, whatever else is missing', () => {
    expect(describeMismatch({ pending: ['0005_zone'], unknown: 1 })).toMatch(
      /has 1 migration that this release does not know.* Run that release/,
    )
  })
})
