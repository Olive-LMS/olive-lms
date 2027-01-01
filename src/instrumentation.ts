/** Next calls this once, as the server starts. */
export async function register(): Promise<void> {
  // The import stays inside the block: Next also builds this file for the edge
  // runtime, and only a block is left out of that build, with what it imports.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { logRequests } = await import('./server/request-log')
    logRequests({
      now: () => performance.now(),
      write: (line) => process.stdout.write(line),
    })
  }
}
