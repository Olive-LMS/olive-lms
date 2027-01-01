import { eq, getTableColumns } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from '@/db/schema'

/**
 * Makes the demo an institution whose language is a pseudo-locale, and turns
 * what people have written in it into Greek letters.
 *
 * The interface is then accented and the content is Greek, so a plain letter on
 * a screen is a string that came from neither: one written in the code.
 */

const GREEK = 'αβγδεζηθικλμνξοπρστυφχψωϊϋ'

const greek = (text: string) =>
  text.replace(/[a-z]/gi, (letter) => {
    const other = GREEK[letter.toLowerCase().charCodeAt(0) - 97]!
    return letter === letter.toLowerCase() ? other : other.toUpperCase()
  })

/** The fields of a stored document that somebody typed. The rest say how to draw it. */
const TYPED = ['text', 'title', 'alt', 'caption', 'letter']

function rewrite(value: unknown, field?: string): unknown {
  if (typeof value === 'string') return !field || TYPED.includes(field) ? greek(value) : value
  if (Array.isArray(value)) return value.map((item) => rewrite(item, 'item'))
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(
    Object.entries(value).map(([name, inner]) => [name, rewrite(inner, name)]),
  )
}

const WRITTEN: readonly [PgTable, readonly string[]][] = [
  [schema.organizations, ['name']],
  [schema.users, ['name', 'initials', 'program']],
  [schema.terms, ['name']],
  [schema.courses, ['code', 'name', 'tagline']],
  [schema.units, ['title']],
  [schema.lessons, ['title', 'subtitle']],
  [schema.lessonBlocks, ['data']],
  [schema.transcriptCues, ['text']],
  [schema.files, ['name']],
  [schema.notes, ['body']],
  [schema.gradingSchemes, ['name', 'bands']],
  [schema.gradeCategories, ['name']],
  [schema.gradeItems, ['name']],
  [schema.grades, ['feedback']],
  [schema.assignments, ['instructions']],
  [schema.submissions, ['body']],
  [schema.activityEvents, ['body']],
  [schema.notifications, ['body']],
  [schema.calendarEvents, ['title']],
]

const client = postgres(process.env.DATABASE_URL!, { max: 1 })
const db = drizzle(client, { schema })
await db.transaction(async (tx) => {
  for (const [table, columns] of WRITTEN) {
    const [key, id] = Object.entries(getTableColumns(table)).find(([, column]) => column.primary)!
    for (const row of (await tx.select().from(table)) as Record<string, unknown>[]) {
      const changes = Object.fromEntries(columns.map((name) => [name, rewrite(row[name])]))
      await tx.update(table).set(changes).where(eq(id, row[key]))
    }
  }
  await tx.update(schema.organizations).set({ locale: process.env.PSEUDO_LOCALE! })
})
await client.end()
