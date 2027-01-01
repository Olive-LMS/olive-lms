import { z } from 'zod'

/** A calendar day as a date input sends it. Rejects a day the month does not have. */
export const day = (message: string) => z.iso.date(message)

/** Work due on a day can arrive until that day ends. */
export const endOf = (date: string) => `${date}T23:59:00.000Z`
