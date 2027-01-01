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

describe('a file from before files had other owners', () => {
  const db = new PGlite()
  const insert = (columns: string, values: string) =>
    db.exec(`
      insert into files (id, org_id, uploaded_by, name, content_type, size, ${columns})
        select gen_random_uuid(), id, 'usr_ines', 'a.png', 'image/png', 7, ${values}
        from organizations
    `)

  beforeAll(async () => {
    const adds = adding('owner_kind')
    await run(db, migrations.slice(0, adds))
    await db.exec(`
      insert into organizations (name, slug) values ('École Zürich', 'ecole-zurich');
      insert into users (id, org_id, name, initials, email)
        select 'usr_ines', id, 'Inès Roth', 'IR', 'ines@ecole.test' from organizations;
      insert into terms (id, org_id, name, starts_on, ends_on)
        select 'trm_1', id, 'Spring', '2026-02-16', '2026-05-29' from organizations;
      insert into courses (id, org_id, term_id, code, name)
        select 'crs_1', id, 'trm_1', 'BIO1', 'Biology' from organizations;
      insert into files (id, org_id, course_id, uploaded_by, name, content_type, size)
        select 'file_1', id, 'crs_1', 'usr_ines', 'pond.pdf', 'application/pdf', 4013
        from organizations;
    `)
    await run(db, migrations.slice(adds))
  })

  it('still belongs to its course', async () => {
    const { rows } = await db.query(
      `select id, owner_kind, course_id, person_id from files where id = 'file_1'`,
    )
    expect(rows).toEqual([
      { id: 'file_1', owner_kind: 'course', course_id: 'crs_1', person_id: null },
    ])
  })

  it.each([
    ['owner_kind, course_id', `'course', 'crs_1'`],
    ['owner_kind, person_id', `'person', 'usr_ines'`],
    ['owner_kind', `'institution'`],
    // What a release that knows only of courses writes.
    ['course_id', `'crs_1'`],
  ])('can have %s set to %s', async (columns, values) => {
    await insert(columns, values)
  })

  it.each([
    ['owner_kind', `'course'`],
    ['owner_kind', `'person'`],
    ['owner_kind', `'group'`],
    ['owner_kind, person_id', `'course', 'usr_ines'`],
    ['owner_kind, course_id', `'person', 'crs_1'`],
    ['owner_kind, course_id', `'institution', 'crs_1'`],
    ['owner_kind, person_id', `'institution', 'usr_ines'`],
    ['owner_kind, course_id, person_id', `'course', 'crs_1', 'usr_ines'`],
    ['owner_kind, course_id, person_id', `'person', 'crs_1', 'usr_ines'`],
  ])('cannot have %s set to %s', async (columns, values) => {
    await expect(insert(columns, values)).rejects.toThrow(/files_owner_check/)
  })

  it('cannot belong to a person there is not', async () => {
    await expect(insert('owner_kind, person_id', `'person', 'usr_nobody'`)).rejects.toThrow(
      /files_person_id_users_id_fk/,
    )
  })

  it('was checked against both, and can be found by its person', async () => {
    const { rows } = await db.query(
      `select conname, convalidated from pg_constraint
       where conname in ('files_owner_check', 'files_person_id_users_id_fk') order by conname`,
    )
    expect(rows).toEqual([
      { conname: 'files_owner_check', convalidated: true },
      { conname: 'files_person_id_users_id_fk', convalidated: true },
    ])
    const { rows: indexes } = await db.query(
      `select indisvalid from pg_index where indexrelid = 'files_person_id_idx'::regclass`,
    )
    expect(indexes).toEqual([{ indisvalid: true }])
  })
})
