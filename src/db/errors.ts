/**
 * Whether a write was refused because it would have duplicated a unique value.
 *
 * Drizzle wraps the driver's error, so the SQLSTATE can be one level down.
 */
export function isDuplicate(error: unknown): boolean {
  for (let e = error; e instanceof Error; e = e.cause) {
    if ('code' in e && e.code === '23505') return true
  }
  return false
}
