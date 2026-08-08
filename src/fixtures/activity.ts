import type { ActivityEvent, CalendarEvent } from './types'

/**
 * The week `REFERENCE_NOW` falls in (18–24 May 2026). Unit 6 supplies one
 * event per lesson; unit 7 supplies a second unit's worth of events, which is
 * what gives the dashboard's weekly view two course columns instead of one.
 */
export const calendarEvents: readonly CalendarEvent[] = [
  {
    id: 'cal_psy101_6_1',
    courseId: 'crs_psy101',
    unitId: 'unit_psy101_6',
    lessonId: 'lsn_psy101_6_1',
    kind: 'lecture',
    title: 'Foundations of Early Intervention',
    startsAt: '2026-05-20T09:00:00.000Z',
    endsAt: '2026-05-20T11:00:00.000Z',
  },
  {
    id: 'cal_psy101_6_2',
    courseId: 'crs_psy101',
    unitId: 'unit_psy101_6',
    lessonId: 'lsn_psy101_6_2',
    kind: 'lab',
    title: 'Introduction to Psychology: Carl Jung and Psychoanalytics',
    startsAt: '2026-05-20T12:30:00.000Z',
    endsAt: '2026-05-20T13:30:00.000Z',
  },
  {
    id: 'cal_psy101_6_3',
    courseId: 'crs_psy101',
    unitId: 'unit_psy101_6',
    lessonId: 'lsn_psy101_6_3',
    kind: 'exam',
    title: 'Unit 6 Quiz: Reviewing Key Concepts',
    startsAt: '2026-05-20T15:00:00.000Z',
    endsAt: '2026-05-20T16:00:00.000Z',
  },
  {
    id: 'cal_psy101_7_1',
    courseId: 'crs_psy101',
    unitId: 'unit_psy101_7',
    lessonId: 'lsn_psy101_7_1',
    kind: 'lecture',
    title: 'Cognitive Behavioral Therapy',
    startsAt: '2026-05-21T09:00:00.000Z',
    endsAt: '2026-05-21T10:30:00.000Z',
  },
  {
    id: 'cal_psy101_7_3',
    courseId: 'crs_psy101',
    unitId: 'unit_psy101_7',
    lessonId: 'lsn_psy101_7_3',
    kind: 'exam',
    title: 'Unit 7 Quiz: Measuring Treatment Outcomes',
    startsAt: '2026-05-22T15:00:00.000Z',
    endsAt: '2026-05-22T16:00:00.000Z',
  },
]

/**
 * The activity feed. Mostly `usr_donna`'s, plus one row for `usr_anisha` so a
 * query that reads this fixture has another learner's data to wrongly leak
 * if it forgets to filter by user. Every body is distinct — the prototype
 * repeated one string five times.
 */
export const activityEvents: readonly ActivityEvent[] = [
  {
    id: 'act_donna_cohort_1',
    userId: 'usr_donna',
    courseId: 'crs_psy101',
    actorId: null,
    kind: 'cohort',
    body: "85% of your class-mates have completed this week's assignments on time",
    occurredAt: '2026-05-17T10:00:00.000Z',
  },
  {
    id: 'act_donna_feedback_1',
    userId: 'usr_donna',
    courseId: 'crs_psy101',
    actorId: null,
    kind: 'feedback',
    body: 'You received a response to your submitted assignment - PSY101 - Week 3',
    occurredAt: '2026-05-17T14:00:00.000Z',
  },
  // The source design's overdue notice names a course this catalog doesn't
  // have; this one points at a course Donna is actually enrolled in instead.
  {
    id: 'act_donna_overdue_1',
    userId: 'usr_donna',
    courseId: 'crs_soc101',
    actorId: null,
    kind: 'overdue',
    body: 'OVERDUE - SOC101 - Peer-Graded Assignment',
    occurredAt: '2026-05-19T08:00:00.000Z',
  },
  {
    id: 'act_donna_teamwork_carl',
    userId: 'usr_donna',
    courseId: 'crs_psy101',
    actorId: 'usr_carl',
    kind: 'teamwork',
    body: 'Carl Winkel posted an update and a call to action in your PSY101 study group',
    occurredAt: '2026-05-20T09:58:00.000Z',
  },
  {
    id: 'act_donna_teamwork_anisha',
    userId: 'usr_donna',
    courseId: 'crs_soc101',
    actorId: 'usr_anisha',
    kind: 'teamwork',
    body: "Anisha Bowes shared an update on this week's SOC101 reading group",
    occurredAt: '2026-05-20T09:55:00.000Z',
  },
  // Not Donna's. Exists so a query that reads activityEvents without
  // filtering by userId has something real to wrongly include.
  {
    id: 'act_anisha_overdue_1',
    userId: 'usr_anisha',
    courseId: 'crs_soc101',
    actorId: null,
    kind: 'overdue',
    body: 'OVERDUE - SOC101 - Reading Response',
    occurredAt: '2026-05-19T09:00:00.000Z',
  },
]
