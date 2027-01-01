import { z } from 'zod'

/** A calendar day as a date input sends it. Rejects a day the month does not have. */
export const day = (message: string) => z.iso.date(message)
