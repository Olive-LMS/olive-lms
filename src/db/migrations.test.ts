// @vitest-environment node
import { PGlite } from '@electric-sql/pglite'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { beforeAll, describe, expect, it } from 'vitest'

const migrations = readMigrationFiles({ migrationsFolder: 'src/db/migrations' })

/** In one transaction, as Drizzle runs them. A migration may close it and open another. */
async function run(db: PGlite, some: typeof migrations) {
  await db.exec('BEGIN')
  for (const { sql } of some) for (const statement of sql) await db.exec(statement)
  await db.exec('COMMIT')
}
/** Where the migrations split into those before a column and those from it on. */
const adding = (column: string) =>
  migrations.findIndex(({ sql }) =>
    sql.some((statement) => statement.includes(`ADD COLUMN "${column}"`)),
  )

describe('an institution from before time zones were stored', () => {
  const db = new PGlite()

  beforeAll(async () => {
    const adds = adding('time_zone')
    await run(db, migrations.slice(0, adds))
    await db.exec(`insert into organizations (name, slug) values ('École Zürich', 'ecole-zurich')`)
    await run(db, migrations.slice(adds))
  })

  it('is in UTC, and in English', async () => {
    const { rows } = await db.query('select name, time_zone, locale from organizations')
    expect(rows).toEqual([{ name: 'École Zürich', time_zone: 'UTC', locale: 'en' }])
  })
})

describe('a person from before accounts had a status', () => {
  const db = new PGlite()

  beforeAll(async () => {
    const adds = adding('status')
    await run(db, migrations.slice(0, adds))
    await db.exec(`
      insert into organizations (name, slug) values ('École Zürich', 'ecole-zurich');
      insert into users (id, org_id, name, initials, email)
        select 'usr_ines', id, 'Inès Roth', 'IR', 'ines@ecole.test' from organizations;
    `)
    await run(db, migrations.slice(adds))
  })

  it('is active, and has not been seen', async () => {
    const { rows } = await db.query('select id, status, last_seen_at from users')
    expect(rows).toEqual([{ id: 'usr_ines', status: 'active', last_seen_at: null }])
  })

  it('can only be given a status there is', async () => {
    await expect(db.exec(`update users set status = 'suspended'`)).rejects.toThrow(
      /users_status_check/,
    )
    await db.exec(`update users set status = 'invited'`)
  })

  it('was checked against the statuses there are', async () => {
    const { rows } = await db.query(
      `select convalidated from pg_constraint where conname = 'users_status_check'`,
    )
    expect(rows).toEqual([{ convalidated: true }])
  })
})
