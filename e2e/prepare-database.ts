import postgres from 'postgres'

/**
 * Creates the database the browser tests run against, if it is not there yet.
 *
 * `DATABASE_URL` already names it. Creating a database needs a connection to
 * another one on the same server, and `postgres` is always there.
 */
const url = new URL(process.env.DATABASE_URL!)
const name = url.pathname.slice(1)
url.pathname = '/postgres'

const sql = postgres(url.href, { max: 1 })
const [existing] = await sql`select 1 from pg_database where datname = ${name}`
if (!existing) await sql`create database ${sql(name)}`
await sql.end()
