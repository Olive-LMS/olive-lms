import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'
import http from 'node:http'

type Identity = { userId: string | null; orgId: string | null }

/**
 * Kept on `globalThis` because Next bundles `instrumentation.ts` apart from the
 * pages, so each side holds its own copy of this module.
 */
const shared = globalThis as { oliveRequest?: AsyncLocalStorage<Identity> }
const requests = (shared.oliveRequest ??= new AsyncLocalStorage<Identity>())

/** Names who the request being answered belongs to, in its log line. */
export function identify(user: { id: string; orgId: string }): void {
  const identity = requests.getStore()
  if (!identity) return
  identity.userId = user.id
  identity.orgId = user.orgId
}

/**
 * The path alone. A query string can carry anything, and a target written as a
 * whole address can carry a password.
 */
function pathOf(target: string): string {
  if (target.startsWith('/')) return target.split(/[?#]/, 1)[0]
  return URL.canParse(target) ? new URL(target).pathname : '*'
}

/**
 * Writes one line of JSON for every request an HTTP server in this process
 * takes, when its response closes.
 *
 * The line holds only what is listed here. Headers, cookies, query strings and
 * bodies are never read.
 *
 * `now` counts milliseconds and only its differences are used. Returns a
 * function that stops the logging.
 */
export function logRequests({
  now,
  write,
}: {
  now: () => number
  write: (line: string) => void
}): () => void {
  const original = http.Server.prototype.emit
  // Its overloads are typed one event at a time, and this passes on any of them.
  const emit = original as (this: http.Server, event: string, ...args: unknown[]) => boolean

  http.Server.prototype.emit = function (this: http.Server, event: string, ...args: unknown[]) {
    if (event !== 'request') return emit.call(this, event, ...args)

    const [request, response] = args as [http.IncomingMessage, http.ServerResponse]
    const identity: Identity = { userId: null, orgId: null }
    const requestId = randomUUID()
    const started = now()
    response.once('close', () => {
      write(
        `${JSON.stringify({
          requestId,
          ...identity,
          method: request.method,
          path: pathOf(request.url ?? ''),
          // Null when the client left before there was an answer.
          status: response.headersSent ? response.statusCode : null,
          durationMs: Math.round(now() - started),
        })}\n`,
      )
    })
    return requests.run(identity, () => emit.call(this, event, ...args))
  } as typeof original

  return () => {
    http.Server.prototype.emit = original
  }
}
