import { beforeAll, describe, expect, it, vi } from 'vitest'
import { REFERENCE_NOW } from '@/fixtures/now'
import type { Notification } from '@/fixtures/types'

// A learner who exists only for this file, with notifications authored
// deliberately out of time order — middle, oldest, newest. Proving
// `getNotifications` sorts requires source data that isn't already
// newest-first, and every real row in `src/fixtures/notifications.ts` already
// is (see that module's own comment), so no call against real fixture data
// could ever tell a sorted result from an unsorted one — a version of
// `getNotifications` with no sort at all would pass every ordering assertion
// built from `usr_donna`'s rows too. `getNotifications` sorts by
// `occurredAt`, not by array position, so reordering the real fixture's
// declarations would not even change what a consumer sees — but it would
// still be real production data reordered to serve one test's own needs,
// the same reason `enrollment.test.ts` mocks a synthetic `crs_sortprobe`
// course rather than reordering `src/fixtures/content.ts`. Mocking
// `@/fixtures/notifications` — merging these three rows in alongside the
// real ones via `importOriginal` — proves the sort in isolation without
// moving a line in the fixture file itself.
const OUT_OF_ORDER_NOTIFICATIONS = vi.hoisted((): Notification[] => [
  {
    id: 'ntf_sortprobe_mid',
    userId: 'usr_sortprobe',
    kind: 'due',
    body: 'middle',
    href: '/courses/crs_sortprobe',
    occurredAt: '2026-05-15T00:00:00.000Z',
    readAt: null,
  },
  {
    id: 'ntf_sortprobe_old',
    userId: 'usr_sortprobe',
    kind: 'due',
    body: 'oldest',
    href: '/courses/crs_sortprobe',
    occurredAt: '2026-05-10T00:00:00.000Z',
    readAt: null,
  },
  {
    id: 'ntf_sortprobe_new',
    userId: 'usr_sortprobe',
    kind: 'due',
    body: 'newest',
    href: '/courses/crs_sortprobe',
    occurredAt: '2026-05-18T00:00:00.000Z',
    readAt: null,
  },
])

vi.mock('@/fixtures/notifications', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/fixtures/notifications')>()
  return { ...actual, notifications: [...actual.notifications, ...OUT_OF_ORDER_NOTIFICATIONS] }
})

// The rows above need their owner: a notification cannot belong to nobody.
vi.mock('@/fixtures/users', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/fixtures/users')>()
  const owner = { ...actual.users[0]!, id: 'usr_sortprobe', email: 'sort.probe@olivelx.edu' }
  return { ...actual, users: [...actual.users, owner] }
})

import { getNotifications } from './notifications'
import { loadDemoDatabase } from '@/test/db'

vi.mock('@/db/client', () => import('@/test/db'))
beforeAll(loadDemoDatabase)

describe('getNotifications', () => {
  it('returns only the named learner’s rows', async () => {
    const { rows } = await getNotifications('usr_donna', REFERENCE_NOW, 'UTC')
    expect(rows.map((r) => r.id)).not.toContain('ntf_anisha_due_1')
    expect(rows.length).toBe(6)
  })

  it('counts only the named learner’s unread rows', async () => {
    // The fixture set holds an unread row belonging to someone else.
    const { unreadCount } = await getNotifications('usr_donna', REFERENCE_NOW, 'UTC')
    expect(unreadCount).toBe(2)
  })

  it('derives unread from the absence of a read timestamp', async () => {
    const { rows } = await getNotifications('usr_donna', REFERENCE_NOW, 'UTC')
    expect(rows.find((r) => r.id === 'ntf_donna_due_1')!.isUnread).toBe(true)
    expect(rows.find((r) => r.id === 'ntf_donna_grade_1')!.isUnread).toBe(false)
  })

  it('orders rows newest first', async () => {
    const { rows } = await getNotifications('usr_donna', REFERENCE_NOW, 'UTC')
    expect(rows[0]!.id).toBe('ntf_donna_due_1')
    expect(rows.at(-1)!.id).toBe('ntf_donna_due_2')
  })

  it('sorts rows newest first even when the source data is not, unlike the case above', async () => {
    // `usr_donna`'s rows above can't prove the sort is doing anything: they
    // are already newest-first in the fixture file itself, so a query that
    // never sorted at all would still pass the assertion above. `usr_sortprobe`
    // exists (mocked in above `@/fixtures/notifications`) with its three rows
    // authored middle, oldest, newest — neither ascending nor descending — so
    // only a real sort produces newest-first output here.
    const { rows } = await getNotifications('usr_sortprobe', REFERENCE_NOW, 'UTC')
    expect(rows.map((r) => r.id)).toEqual([
      'ntf_sortprobe_new',
      'ntf_sortprobe_mid',
      'ntf_sortprobe_old',
    ])
  })

  it('labels each row relative to the clock it was given, not the system one', async () => {
    const { rows } = await getNotifications('usr_donna', REFERENCE_NOW, 'UTC')
    expect(rows[0]!.ago).toEqual({ unit: 'now', count: 0 })
    const later = await getNotifications('usr_donna', '2026-05-21T10:00:00.000Z', 'UTC')
    expect(later.rows[0]!.ago).toEqual({ unit: 'yesterday', count: 1 })
  })

  it('counts the days on the institution’s calendar', async () => {
    // Thirty-six hours on, it is still the next day in UTC and the one after in Dubai.
    const now = '2026-05-21T22:00:00.000Z'
    const ago = async (zone: string) =>
      (await getNotifications('usr_donna', now, zone)).rows[0]!.ago
    expect(await ago('UTC')).toEqual({ unit: 'yesterday', count: 1 })
    expect(await ago('Asia/Dubai')).toEqual({ unit: 'day', count: 2 })
  })

  it('labels a read row from when it happened, not from when it was read', async () => {
    // Every assertion above reads `rows[0]`, which is unread — its `readAt`
    // is null, so a label built from the wrong field is indistinguishable
    // there. `ntf_donna_grade_1` occurred at 08:00 and was read at 08:30,
    // two hours and one hour before REFERENCE_NOW respectively, so only a
    // read row can tell the two fields apart.
    const { rows } = await getNotifications('usr_donna', REFERENCE_NOW, 'UTC')
    const read = rows.find((r) => r.id === 'ntf_donna_grade_1')!
    expect(read.isUnread).toBe(false)
    expect(read.ago).toEqual({ unit: 'hour', count: 2 })
  })

  it('returns an empty view for a learner with nothing', async () => {
    const view = await getNotifications('usr_nobody', REFERENCE_NOW, 'UTC')
    expect(view.rows).toEqual([])
    expect(view.unreadCount).toBe(0)
  })
})
