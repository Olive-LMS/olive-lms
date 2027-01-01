// @vitest-environment node
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LIVENESS_PATH, READINESS_PATH } from '@/lib/routes'
import { identify, logRequests } from './request-log'

let lines: string[]
let clock: number
let server: http.Server
let port: number
let stop: () => void
let answer: (request: http.IncomingMessage, response: http.ServerResponse) => unknown

beforeEach(async () => {
  lines = []
  clock = 1000
  stop = logRequests({ now: () => clock, write: (line) => lines.push(line) })
  answer = (_request, response) => response.end()
  server = http.createServer((request, response) => void answer(request, response))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  port = (server.address() as AddressInfo).port
})

afterEach(async () => {
  stop()
  server.closeAllConnections()
  await new Promise((done) => server.close(done))
})

/** Sends one request and waits for its whole answer. */
function send(options: http.RequestOptions, body = ''): Promise<void> {
  return new Promise((done, fail) => {
    http
      .request({ host: '127.0.0.1', port, ...options }, (response) => {
        response.resume()
        response.on('end', done)
      })
      .on('error', fail)
      .end(body)
  })
}

const logged = async (count = 1) => {
  await vi.waitFor(() => expect(lines).toHaveLength(count))
  return lines.map((line) => JSON.parse(line))
}

describe('the request log', () => {
  it('writes one line saying what was asked for, how it was answered and how long it took', async () => {
    answer = (_request, response) => {
      clock += 41.6
      response.writeHead(404).end()
    }
    await send({ method: 'GET', path: '/courses/crs_1' })

    expect(await logged()).toEqual([
      {
        requestId: expect.stringMatching(/^[0-9a-f-]{36}$/),
        userId: null,
        orgId: null,
        method: 'GET',
        path: '/courses/crs_1',
        status: 404,
        durationMs: 42,
      },
    ])
    expect(lines[0].indexOf('\n')).toBe(lines[0].length - 1)
  })

  it('gives each request its own identifier', async () => {
    await send({ path: '/a' })
    await send({ path: '/a' })

    const [first, second] = await logged(2)
    expect(first.requestId).not.toBe(second.requestId)
  })

  it('writes one line when a second copy of this module starts it again', async () => {
    vi.resetModules()
    const copy = await import('./request-log')
    expect(copy.logRequests).not.toBe(logRequests)
    copy.logRequests({ now: () => clock, write: (line) => lines.push(line) })

    await send({ path: '/first' })
    await send({ path: '/second' })
    await vi.waitFor(() => expect(lines.at(-1)).toContain('/second'))
    expect(lines.map((line) => JSON.parse(line).path)).toEqual(['/first', '/second'])
  })

  it('keeps query strings, headers and bodies out of the line', async () => {
    answer = (request, response) => {
      request.resume()
      request.on('end', () => {
        response.setHeader('set-cookie', 'session=secret-new-cookie')
        response.end('secret-answer')
      })
    }
    await send(
      {
        method: 'POST',
        path: '/sign-in?token=secret-query#secret-fragment',
        headers: {
          cookie: 'session=secret-cookie',
          authorization: 'Bearer secret-token',
          'x-file-name': 'secret-file-name',
          'x-request-id': 'secret-request-id',
        },
      },
      'password=secret-field',
    )

    const [line] = await logged()
    expect(line.path).toBe('/sign-in')
    expect(lines.join('')).not.toContain('secret')
  })

  it('keeps the password out of a target written as a whole address', async () => {
    await send({ path: 'http://someone:secret-password@example.test/x?key=secret-query' })

    const [line] = await logged()
    expect(line.path).toBe('/x')
    expect(lines.join('')).not.toContain('secret')
  })

  it('names the person and institution each request was found to belong to', async () => {
    let identified = 0
    answer = async (request, response) => {
      const who = request.url!.slice(1)
      await sleep(5)
      identify({ id: `usr_${who}`, orgId: `org_${who}` })
      // Neither is answered until both are identified, so the two overlap.
      identified += 1
      await vi.waitFor(() => expect(identified).toBe(2))
      response.end()
    }
    await Promise.all([send({ path: '/first' }), send({ path: '/second' })])

    const byPath = Object.fromEntries((await logged(2)).map((line) => [line.path, line]))
    expect(byPath['/first']).toMatchObject({ userId: 'usr_first', orgId: 'org_first' })
    expect(byPath['/second']).toMatchObject({ userId: 'usr_second', orgId: 'org_second' })
  })

  it('logs a request the client gave up on, with no status', async () => {
    let arrived = () => {}
    const reached = new Promise<void>((done) => (arrived = done))
    answer = () => arrived()

    const request = http.request({ host: '127.0.0.1', port, path: '/slow' })
    request.on('error', () => {})
    request.end()
    await reached
    request.destroy()

    expect(await logged()).toMatchObject([{ path: '/slow', status: null }])
  })

  it('leaves out a health route that answered 200, and logs one that did not', async () => {
    answer = (request, response) =>
      void response.writeHead(request.url!.endsWith('?down') ? 503 : 200).end()
    await send({ path: LIVENESS_PATH })
    await send({ path: `${READINESS_PATH}?from=balancer` })
    await send({ path: `${READINESS_PATH}?down` })
    await send({ path: '/courses' })
    await vi.waitFor(() => expect(lines.at(-1)).toContain('/courses'))

    expect(lines.map((line) => JSON.parse(line))).toMatchObject([
      { path: READINESS_PATH, status: 503 },
      { path: '/courses', status: 200 },
    ])
  })
})
