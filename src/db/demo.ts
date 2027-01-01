import { eq, sql } from 'drizzle-orm'
import { hashPassword } from 'better-auth/crypto'
import { activityEvents, calendarEvents } from '@/fixtures/activity'
import { gradeCategories, gradeItems, grades, gradingSchemes } from '@/fixtures/assessment'
import { assignments, submissions } from '@/fixtures/assignments'
import { courses, enrollments, terms } from '@/fixtures/catalog'
import { lessons, transcriptCues, units } from '@/fixtures/content'
import { lessonBlocks } from '@/fixtures/material'
import { notifications } from '@/fixtures/notifications'
import { REFERENCE_NOW } from '@/fixtures/now'
import { lessonProgress, notes } from '@/fixtures/progress'
import { users } from '@/fixtures/users'
import { addDays, dayOf, daysBetween, mondayOf } from '@/lib/zoned-time'
import type { Database } from './client'
import * as schema from './schema'

/**
 * `clearDemo` deletes whatever carries this slug. The colon keeps it out of
 * reach of `slugify`, so no institution can be named into being mistaken for
 * the demo.
 */
export const DEMO_ORG_SLUG = 'demo:olive'

/** Shared by every demo account. Public, which is why `seed.ts` guards where it may run. */
export const DEMO_PASSWORD = 'olive-demo-password'

/** The zone the fixtures' times of day are written in. Its clocks never change. */
const DEMO_TIME_ZONE = 'UTC'

/** The demo term's first morning. */
const COURSES_OPENED_AT = '2026-04-06T09:00:00.000Z'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Moves the demo's dates so that its "today" lands in the week of `now`.
 *
 * The fixtures are written around one Wednesday. Shifting by whole weeks
 * keeps every weekday and time of day, so the Wednesday lab stays on a
 * Wednesday and the term is always in its seventh week.
 */
export function demoShift(now: string): { instant(iso: string): string; day(iso: string): string } {
  const monday = mondayOf(dayOf(REFERENCE_NOW, DEMO_TIME_ZONE))
  const weeks = Math.floor(daysBetween(monday, dayOf(now, DEMO_TIME_ZONE)) / 7)
  return {
    instant: (iso) => new Date(Date.parse(iso) + weeks * WEEK_MS).toISOString(),
    day: (day) => addDays(day, weeks * 7),
  }
}

/**
 * Loads the demo institution into an empty database, in one transaction.
 *
 * `password` gives every account the same credentials. Without it the people
 * exist but nobody can sign in, which is all a query test needs.
 */
export async function loadDemo(
  db: Database,
  { now = REFERENCE_NOW, password }: { now?: string; password?: string } = {},
): Promise<void> {
  const shift = demoShift(now)
  const passwordHash = password ? await hashPassword(password) : null

  await db.transaction(async (tx) => {
    const [org] = await tx
      .insert(schema.organizations)
      .values({ name: 'Olive Demo University', slug: DEMO_ORG_SLUG, timeZone: DEMO_TIME_ZONE })
      .returning()
    const orgId = org!.id
    const owned = <T extends object>(rows: readonly T[]) => rows.map((row) => ({ ...row, orgId }))

    await tx.insert(schema.users).values(owned(users))
    if (passwordHash) {
      await tx.insert(schema.accounts).values(
        users.map((u) => ({
          userId: u.id,
          accountId: u.id,
          providerId: 'credential',
          password: passwordHash,
        })),
      )
    }

    await tx.insert(schema.terms).values(
      owned(terms).map((t) => ({
        ...t,
        startsOn: shift.day(t.startsOn),
        endsOn: shift.day(t.endsOn),
      })),
    )
    await tx.insert(schema.courses).values(
      owned(courses).map((c, catalogOrder) => ({
        ...c,
        catalogOrder,
        publishedAt: shift.instant(COURSES_OPENED_AT),
      })),
    )
    await tx
      .insert(schema.enrollments)
      .values(owned(enrollments).map((e) => ({ ...e, enrolledAt: shift.instant(e.enrolledAt) })))

    await tx.insert(schema.units).values(
      owned(units).map(({ release, ...u }) => ({
        ...u,
        releaseKind: release.kind,
        releaseAfterUnitId: release.kind === 'afterUnit' ? release.unitId : null,
        releaseAt: release.kind === 'onDate' ? shift.instant(release.at) : null,
      })),
    )
    await tx.insert(schema.lessons).values(owned(lessons))
    await tx.insert(schema.lessonBlocks).values(owned(lessonBlocks))
    await tx.insert(schema.transcriptCues).values(owned(transcriptCues))

    await tx.insert(schema.lessonProgress).values(
      owned(lessonProgress).map((p) => ({
        ...p,
        completedAt: p.completedAt && shift.instant(p.completedAt),
        updatedAt: shift.instant(p.completedAt ?? REFERENCE_NOW),
      })),
    )
    await tx
      .insert(schema.notes)
      .values(owned(notes).map((n) => ({ ...n, createdAt: shift.instant(n.createdAt) })))

    await tx.insert(schema.gradingSchemes).values(owned(gradingSchemes))
    await tx.insert(schema.gradeCategories).values(owned(gradeCategories))
    await tx
      .insert(schema.gradeItems)
      .values(owned(gradeItems).map((i) => ({ ...i, dueAt: shift.instant(i.dueAt) })))
    await tx.insert(schema.assignments).values(
      owned(assignments).map((a) => ({
        ...a,
        lateUntil: a.lateUntil && shift.instant(a.lateUntil),
      })),
    )
    await tx
      .insert(schema.submissions)
      .values(owned(submissions).map((s) => ({ ...s, submittedAt: shift.instant(s.submittedAt) })))
    await tx
      .insert(schema.grades)
      .values(owned(grades).map((g) => ({ ...g, gradedAt: shift.instant(g.gradedAt) })))

    await tx.insert(schema.calendarEvents).values(
      owned(calendarEvents).map((e) => ({
        ...e,
        startsAt: shift.instant(e.startsAt),
        endsAt: shift.instant(e.endsAt),
      })),
    )
    await tx
      .insert(schema.activityEvents)
      .values(owned(activityEvents).map((e) => ({ ...e, occurredAt: shift.instant(e.occurredAt) })))
    await tx.insert(schema.notifications).values(
      owned(notifications).map((n) => ({
        ...n,
        occurredAt: shift.instant(n.occurredAt),
        readAt: n.readAt && shift.instant(n.readAt),
      })),
    )
  })
}

/**
 * Removes the demo institution and everything it owns.
 *
 * Refuses when any other institution exists: this is a convenience for
 * refreshing demo dates, and real records are never its to touch.
 */
export async function clearDemo(db: Database): Promise<void> {
  await db.transaction(async (tx) => {
    const others = await tx
      .select({ slug: schema.organizations.slug })
      .from(schema.organizations)
      .where(sql`${schema.organizations.slug} <> ${DEMO_ORG_SLUG}`)
      .limit(1)
    if (others.length > 0) {
      throw new Error(`This database belongs to "${others[0]!.slug}", so demo data was not loaded.`)
    }
    // Courses first: they hold their term by a reference that does not cascade.
    await tx.delete(schema.courses)
    await tx.delete(schema.organizations).where(eq(schema.organizations.slug, DEMO_ORG_SLUG))
  })
}
