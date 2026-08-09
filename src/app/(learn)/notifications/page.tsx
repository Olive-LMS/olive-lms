import { CURRENT_USER_ID } from '@/fixtures/users'
import { REFERENCE_NOW } from '@/fixtures/now'
import { NotificationRow } from '@/components/olive/notifications/notification-row'
import { NotificationsEmpty } from '@/components/olive/notifications/notifications-empty'
import { getNotifications } from '@/server/queries/notifications'

/**
 * The design's "Mark all as read" button is omitted: it writes, and there is
 * nowhere to write. `getNotifications` has no companion mutation, and
 * `readAt` is a fixture fact, not client state a button here could flip.
 */
export default async function NotificationsPage() {
  const { rows } = await getNotifications(CURRENT_USER_ID, REFERENCE_NOW)

  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">Notifications</h1>
      {rows.length === 0 ? (
        <div className="mt-6">
          <NotificationsEmpty />
        </div>
      ) : (
        <ul role="list" className="mt-6 flex flex-col gap-2">
          {rows.map((row) => (
            <li key={row.id}>
              <NotificationRow row={row} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
