import { getRequestConfig } from 'next-intl/server'
import { catalogueFor } from './catalogue'
import { formats } from './formats'
import { currentInstitution } from './institution'

/** What next-intl asks for once per request. */
export default getRequestConfig(async () => {
  const { locale, timeZone } = await currentInstitution()
  return { ...catalogueFor(locale), timeZone, formats }
})
