/**
 * A new identifier such as `crs_9b1deb4d3b7d4bad9bdd2b0d7b3dcb6d`.
 *
 * The prefix names the kind of row, so an id is recognisable in a URL, a log
 * line, or a support request without knowing which table it came from.
 */
export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replaceAll('-', '')}`
}
