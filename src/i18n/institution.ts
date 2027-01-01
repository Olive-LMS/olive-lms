import { unstable_rethrow } from 'next/navigation'
import { cache } from 'react'
import { getCurrentUser } from '@/server/auth/current-user'
import { getInstitutionSettings, type InstitutionSettings } from '@/server/queries/institution'
import { FALLBACK_LOCALE } from './catalogue'

/** Before anyone signs in, no institution is known. */
const UNKNOWN: InstitutionSettings = { locale: FALLBACK_LOCALE, timeZone: 'UTC' }

/**
 * The settings of the institution whose person this request is for.
 *
 * Asked by the root layout, which the page for errors is drawn inside. A
 * failure here would leave nothing to draw it in, so it is passed over: whatever
 * the page itself asks for next fails too, and that is what gets logged.
 */
export const currentInstitution = cache(async (): Promise<InstitutionSettings> => {
  try {
    const user = await getCurrentUser()
    return user ? await getInstitutionSettings(user.orgId) : UNKNOWN
  } catch (error) {
    unstable_rethrow(error)
    return UNKNOWN
  }
})
