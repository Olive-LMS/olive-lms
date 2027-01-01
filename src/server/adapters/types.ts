import type { Database } from '@/db/client'
import type { Actor } from '@/server/operations/operation'

/**
 * Every external service Olive depends on is reached through one of these
 * interfaces. Application code must never import a vendor SDK directly —
 * that is what keeps the project self-hostable against different providers.
 */

export interface EmailMessage {
  to: string
  subject: string
  html: string
  text?: string
}

export interface EmailResult {
  id: string
}

export interface EmailTransport {
  send(message: EmailMessage): Promise<EmailResult>
}

/** Resolved identity, however the user authenticated. */
export interface IdentityClaims {
  subject: string
  email: string
  name?: string
  groups?: string[]
}

export interface IdentityProvider {
  /** Begin authentication; returns the URL to redirect the browser to. */
  authorizeUrl(state: string): Promise<string>
  /** Exchange a provider callback for verified claims. */
  callback(params: Record<string, string>): Promise<IdentityClaims>
}

/** Part of a file, as the positions of its first and last bytes, counted from 0. */
export interface ByteRange {
  start: number
  end: number
}

/**
 * Where uploaded files are kept. A file goes in and comes out through the
 * application, so storage never has to be reachable from a browser and every
 * download can be checked against who is asking.
 *
 * A key is one path segment of letters, digits, `_` and `-`.
 */
export interface ObjectStorage {
  /** Keeps nothing under `key` unless all `size` bytes arrive. */
  put(
    key: string,
    body: ReadableStream<Uint8Array>,
    size: number,
    contentType: string,
  ): Promise<void>
  /**
   * The file's bytes, or only those in `range`, which has to lie inside the
   * file. Null when there is nothing under `key`.
   */
  get(key: string, range?: ByteRange): Promise<ReadableStream<Uint8Array> | null>
  /** Succeeds when there was nothing to delete. */
  delete(key: string): Promise<void>
}

export interface VideoHost {
  /** Playback URL for an asset, HLS where the host supports it. */
  playbackUrl(assetKey: string): Promise<string>
}

export interface SearchIndex {
  query(term: string, limit: number): Promise<Array<{ id: string; kind: string; title: string }>>
}

/** What each kind of job is told, by the name of the kind. Kept as JSON until it runs. */
export type JobInputs<Kinds> = { [Kind in keyof Kinds]: object }

/** One kind, who it is done as, and what that kind is told. */
export type Job<Kinds> = {
  [Kind in keyof Kinds]: { kind: Kind; actor: Pick<Actor, 'id' | 'orgId'>; input: Kinds[Kind] }
}[keyof Kinds]

/**
 * Does a job. Throwing means it has to be tried again.
 *
 * It can be called again after it has done its work, when the process dies
 * before that is recorded. Writes that have to happen once go in the function it
 * may return, which runs in the transaction that records the job as done.
 */
export type JobHandler<Input> = (
  actor: Actor,
  input: Input,
  now: string,
) => Promise<void | ((tx: Database) => Promise<void>)>

export interface RunningJobs {
  /**
   * Takes no more jobs, and waits up to `graceMs` for those already taken. Any
   * still running then can be taken by another process at once.
   */
  stop(graceMs: number): Promise<void>
}

/** Work that is done after the change that asked for it, and survives a restart. */
export interface JobQueue<Kinds extends JobInputs<Kinds>> {
  /**
   * Adds a job as part of `tx`. It runs once that commits, and never if it
   * rolls back.
   */
  enqueue(tx: Database, job: Job<Kinds>): Promise<void>
  /** Runs jobs of these kinds in this process, whoever added them, until stopped. */
  start(
    handlers: { [Kind in keyof Kinds]: JobHandler<Kinds[Kind]> },
    now: () => string,
  ): RunningJobs
}
