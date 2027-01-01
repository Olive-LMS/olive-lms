import { getTranslations } from 'next-intl/server'
import { requireUser } from '@/server/auth/current-user'
import { requestNow } from '@/server/clock'
import { NotificationRow } from '@/components/olive/notifications/notification-row'
import { NotificationsEmpty } from '@/components/olive/notifications/notifications-empty'
import { getNotifications } from '@/server/queries/notifications'
import { getInstitutionSettings } from '@/server/queries/institution'

/**
 * The design's "Mark all as read" button is omitted: it writes, and
 * `getNotifications` has no companion mutation for it to call.
 */
export default async function NotificationsPage() {
  const user = await requireUser()
  const t = await getTranslations('notifications')
  const { timeZone } = await getInstitutionSettings(user.orgId)
  const { rows } = await getNotifications(user.id, requestNow(), timeZone)

  return (
    <>
      <h1 className="text-[22px] font-extrabold tracking-tight">{t('title')}</h1>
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
