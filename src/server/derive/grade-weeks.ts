import type { GradingScheme } from '@/fixtures/types'

/**
 * The percentage at which a result starts passing under this scheme.
 *
 * Returns Infinity when no band passes, so a caller comparing `percent >=
 * passingFloor(scheme)` credits nothing rather than crediting everything —
 * which is what `Math.min()` of an empty list would do if the sign were the
 * other way round.
 */
export function passingFloor(scheme: GradingScheme): number {
  const floors = scheme.bands.filter((b) => b.isPassing).map((b) => b.min)
  return floors.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...floors)
}
