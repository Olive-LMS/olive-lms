import { courseHref, gradesHref, lessonHref } from '@/lib/routes'
import { CURRENT_USER_ID } from './users'
import type { Notification } from './types'

/**
 * Six notifications for the learner, plus one belonging to someone else.
 *
 * The foreign row exists so a query that reads this module without filtering
 * by user has something real to wrongly include — the same discipline
 * `activityEvents` uses. It is `unread` on purpose: an unread count built
 * from every row regardless of owner is a different mistake from a list
 * built the same way, and a read foreign row would only ever catch the list.
 *
 * Two rows are unread and four are read, so the empty state is unreachable
 * from this data and the unread count has a value other than zero or all.
 */
export const notifications: readonly Notification[] = [
  {
    id: 'ntf_donna_due_1',
    userId: CURRENT_USER_ID,
    kind: 'due',
    body: 'OVERDUE — SOC101 — Peer-Graded Assignment is due in 2 hours',
    href: courseHref('crs_soc101'),
    occurredAt: '2026-05-20T09:59:30.000Z',
    readAt: null,
  },
  {
    id: 'ntf_donna_lesson_1',
    userId: CURRENT_USER_ID,
    kind: 'lesson',
    body: 'Lecture tomorrow at 9am — Cognitive Behavioral Therapy',
    href: lessonHref('crs_psy101', 'unit_psy101_7', 'lsn_psy101_7_1'),
    occurredAt: '2026-05-20T09:55:00.000Z',
    readAt: null,
  },
  {
    id: 'ntf_donna_grade_1',
    userId: CURRENT_USER_ID,
    kind: 'grade',
    body: 'Your Discussion Participation grade for PSY101 has been posted: 87/100',
    href: gradesHref('crs_psy101'),
    occurredAt: '2026-05-20T08:00:00.000Z',
    readAt: '2026-05-20T08:30:00.000Z',
  },
  {
    id: 'ntf_donna_message_1',
    userId: CURRENT_USER_ID,
    kind: 'message',
    body: 'Anisha Bowes replied in your SOC101 reading group',
    href: courseHref('crs_soc101'),
    occurredAt: '2026-05-19T16:20:00.000Z',
    readAt: '2026-05-19T17:00:00.000Z',
  },
  {
    id: 'ntf_donna_lesson_2',
    userId: CURRENT_USER_ID,
    kind: 'lesson',
    body: "85% of your class-mates have completed this week's assignments on time",
    href: courseHref('crs_psy101'),
    occurredAt: '2026-05-17T10:00:00.000Z',
    readAt: '2026-05-17T11:00:00.000Z',
  },
  {
    id: 'ntf_donna_due_2',
    userId: CURRENT_USER_ID,
    kind: 'due',
    body: 'Reminder — PSY101 Comprehensive Final Assessment opens in 4 weeks',
    href: courseHref('crs_psy101'),
    occurredAt: '2026-05-17T09:00:00.000Z',
    readAt: '2026-05-17T09:05:00.000Z',
  },
  // Not the learner's, and unread: a query missing its owner filter would
  // both list this row and inflate the unread count.
  {
    id: 'ntf_anisha_due_1',
    userId: 'usr_anisha',
    kind: 'due',
    body: 'OVERDUE — SOC101 — Reading Response',
    href: courseHref('crs_soc101'),
    occurredAt: '2026-05-19T09:00:00.000Z',
    readAt: null,
  },
]
