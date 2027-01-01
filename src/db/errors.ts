/** Whether a write was refused because it would have duplicated a unique value. */
export function isDuplicate(error: unknown): boolean {
  return hasState(error, '23505')
}

/** Whether a query named a table, or a schema, that is not there. */
export function isMissingTable(error: unknown): boolean {
  return hasState(error, '42P01')
}

/** Drizzle wraps the driver's error, so the SQLSTATE can be one level down. */
function hasState(error: unknown, state: string): boolean {
  for (let e = error; e instanceof Error; e = e.cause) {
    if ('code' in e && e.code === state) return true
  }
  return false
}
