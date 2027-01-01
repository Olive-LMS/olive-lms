// @vitest-environment node
import { PGlite } from '@electric-sql/pglite'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { beforeAll, describe, expect, it } from 'vitest'

const migrations = readMigrationFiles({ migrationsFolder: 'src/db/migrations' })
const db = new PGlite()

async function run(some: typeof migrations) {
  for (const { sql } of some) for (const statement of sql) await db.exec(statement)
}

describe('an institution from before time zones were stored', () => {
  beforeAll(async () => {
    const adds = migrations.findIndex(({ sql }) =>
      sql.some((statement) => statement.includes('ADD COLUMN "time_zone"')),
    )
    await run(migrations.slice(0, adds))
    await db.exec(`insert into organizations (name, slug) values ('École Zürich', 'ecole-zurich')`)
    await run(migrations.slice(adds))
  })

  it('is in UTC, and in English', async () => {
    const { rows } = await db.query('select name, time_zone, locale from organizations')
    expect(rows).toEqual([{ name: 'École Zürich', time_zone: 'UTC', locale: 'en' }])
  })
})
