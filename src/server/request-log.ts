import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'
import http from 'node:http'
// By its file name, for the reason given in `start-request-log.ts`.
import { LIVENESS_PATH, READINESS_PATH } from '../lib/routes.ts'

type Identity = { userId: string | null; orgId: string | null }

/** Asked every few seconds by whatever watches the server. */
const PROBES: readonly string[] = [LIVENESS_PATH, READINESS_PATH]

/**
 * Kept on `globalThis` because one process can hold several copies of this
 * module: the one Node loads before the server, and the ones Next bundles into
 * `instrumentation.ts` and the pages.
 */
const shared = globalThis as {
  oliveRequest?: AsyncLocalStorage<Identity>
  oliveRequestsLogged?: boolean
}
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
 * takes, when its response closes. A health route that answered 200 has none.
 *
 * The line holds only what is listed here. Headers, cookies, query strings and
 * bodies are never read.
 *
 * `now` counts milliseconds and only its differences are used. Returns a
 * function that stops the logging. Does nothing in a process whose requests are
 * already logged, so each request has one line however many copies call this.
 */
export function logRequests({
  now,
  write,
}: {
  now: () => number
  write: (line: string) => void
}): () => void {
  if (shared.oliveRequestsLogged) return () => {}
  shared.oliveRequestsLogged = true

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
      const path = pathOf(request.url ?? '')
      // Null when the client left before there was an answer.
      const status = response.headersSent ? response.statusCode : null
      if (status === 200 && PROBES.includes(path)) return
      write(
        `${JSON.stringify({
          requestId,
          ...identity,
          method: request.method,
          path,
          status,
          durationMs: Math.round(now() - started),
        })}\n`,
      )
    })
    return requests.run(identity, () => emit.call(this, event, ...args))
  } as typeof original

  return () => {
    http.Server.prototype.emit = original
    shared.oliveRequestsLogged = false
  }
}
