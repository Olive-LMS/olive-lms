import { cache } from 'react'
import { getEnv } from '@/lib/env'

/**
 * The instant this request is answered at, as an ISO string.
 *
 * The one place a screen gets the time from. Cached per request so
 * a page and its layout cannot straddle midnight and disagree about the day.
 * Everything below a page takes `now` as a parameter.
 */
export const requestNow = cache((): string => getEnv().OLIVE_NOW ?? new Date().toISOString())
