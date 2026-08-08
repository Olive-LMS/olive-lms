/**
 * The instant every fixture is authored around.
 *
 * Nothing in the fixture set or the derivation layer reads the system clock.
 * Date-gated release and the dashboard's current week would otherwise change
 * answer as the calendar moved, so tests pinning them would pass today and
 * fail next month for no reason a reader could see.
 *
 * A Wednesday inside the spring term's seventh week, 18–24 May — which is what
 * the dashboard header reads.
 */
export const REFERENCE_NOW = '2026-05-20T10:00:00.000Z'
